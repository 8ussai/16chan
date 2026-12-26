INSERT INTO topics (slug, name, description) VALUES
    ('politics', 'السياسة', 'أخبار ونقاشات سياسية'),
    ('sports', 'الرياضة', 'كرة القدم وكل الرياضات'),
    ('religion', 'الدين', 'أسئلة ونقاشات دينية'),
    ('series', 'المسلسلات', 'مسلسلات عربية وعالمية'),
    ('movies', 'الأفلام', 'أفلام عربية وعالمية'),
    ('anime', 'الأنمي', 'أنمي ومانغا'),
    ('relationships', 'العلاقات', 'الحب والزواج والصداقة والعائلة')
ON CONFLICT (slug) DO UPDATE
  SET name = EXCLUDED.name, description = EXCLUDED.description;
