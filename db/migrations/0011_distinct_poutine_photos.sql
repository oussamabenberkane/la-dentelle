UPDATE "products"
SET "images" = ARRAY['/images/menu/poutine-viande-hachee.jpg']::text[]
WHERE "slug" = 'poutine-viande-hachee'
  AND "images" = ARRAY['/images/restaurant/poutine.jpg']::text[];--> statement-breakpoint
UPDATE "products"
SET "images" = ARRAY['/images/menu/poutine-mixte.jpg']::text[]
WHERE "slug" = 'poutine-mixte'
  AND "images" = ARRAY['/images/restaurant/poutine.jpg']::text[];
