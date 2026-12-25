INSERT INTO topics (slug, name, description) VALUES
    ('football', 'كرة القدم', 'رياضة'),
    ('movies', 'الأفلام', 'ترفيه'),
    ('series', 'المسلسلات', 'ترفيه')
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name, description = EXCLUDED.description;