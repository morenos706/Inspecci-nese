-- La dotación de la brigada se limita a camisa, pantalón y zapatos.
UPDATE "equipment_items" SET "category" = 'Camisa' WHERE "category" = 'Camiseta';
UPDATE "equipment_items" SET "category" = 'Zapatos' WHERE "category" = 'Botas';
UPDATE "equipment_deliveries" SET "category" = 'Camisa' WHERE "category" = 'Camiseta';
UPDATE "equipment_deliveries" SET "category" = 'Zapatos' WHERE "category" = 'Botas';
