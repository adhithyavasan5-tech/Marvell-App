
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Missing Supabase URL or service role key in .env.import");
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const images = JSON.parse(
  fs.readFileSync(
    new URL("./marvel_500_images.json", import.meta.url),
    "utf8"
  )
);

const normalize = (value) => value.trim().toLowerCase();

async function importImages() {
  console.log(`Found ${images.length} image records.`);

  // Fetch existing characters
  const { data: characters, error: characterError } = await supabase
    .from("characters")
    .select("id, name");

  if (characterError) throw characterError;

  const characterMap = new Map(
    characters.map((character) => [
      normalize(character.name),
      character.id,
    ])
  );

  // Fetch already imported image records
  const { data: existingImages, error: existingError } = await supabase
    .from("character_images")
    .select("character_id, image_url");

  if (existingError) throw existingError;

  const existingSet = new Set(
    existingImages.map(
      (item) => `${item.character_id}|${item.image_url}`
    )
  );

  const grouped = new Map();
  const missingCharacters = new Set();

  // Match images with character IDs
  for (const image of images) {
    const characterId = characterMap.get(normalize(image.character));

    if (!characterId) {
      missingCharacters.add(image.character);
      continue;
    }

    if (!grouped.has(characterId)) {
      grouped.set(characterId, []);
    }

    grouped.get(characterId).push(image);
  }

  const records = [];

  for (const [characterId, characterImages] of grouped) {
    characterImages.forEach((image, index) => {
      const key = `${characterId}|${image.image_url}`;

      if (existingSet.has(key)) return;

      records.push({
        character_id: characterId,
        image_url: image.image_url,
        alt: image.alt || null,
        display_order: index + 1,
      });

      existingSet.add(key);
    });
  }

  console.log(`New images to insert: ${records.length}`);

  // Insert in batches
  for (let i = 0; i < records.length; i += 100) {
    const batch = records.slice(i, i + 100);

    const { error } = await supabase
      .from("character_images")
      .insert(batch);

    if (error) throw error;

    console.log(
      `Uploaded ${Math.min(i + 100, records.length)} / ${records.length}`
    );
  }

  console.log("\n========== IMPORT COMPLETE ==========");
  console.log(`Characters matched: ${grouped.size}`);
  console.log(`Images inserted: ${records.length}`);
  console.log(`Missing characters: ${missingCharacters.size}`);

  if (missingCharacters.size) {
    console.log("\nCharacters not found in Supabase:");
    console.log([...missingCharacters].join(", "));
  }
}

importImages().catch((error) => {
  console.error("IMPORT FAILED:", error.message);
  process.exit(1);
});
