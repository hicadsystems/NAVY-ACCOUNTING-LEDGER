-- The 17 schools of the scheme, as the old system names them (docs/decisions/Answers.md, S11). Their addresses and numbers
-- of students are not known, so they are left empty. More are added on School Administration. Insert-only-missing and safe
-- to rerun.
INSERT IGNORE INTO school_schools (code, name, level, city, state_id)
SELECT s.code, s.name, s.level, s.city, r.id
  FROM (
    SELECT 'S01' AS code, 'NNSS Ojo' AS name, 'secondary' AS level, 'Ojo' AS city, 'Lagos' AS state
    UNION ALL SELECT 'S02', 'NNSS Abeokuta', 'secondary', 'Abeokuta', 'Ogun'
    UNION ALL SELECT 'S03', 'NNSS Port Harcourt', 'secondary', 'Port Harcourt', 'Rivers'
    UNION ALL SELECT 'S04', 'NNSS Calabar', 'secondary', 'Calabar', 'Cross River'
    UNION ALL SELECT 'S05', 'NNSS Ogbomoso', 'secondary', 'Ogbomoso', 'Oyo'
    UNION ALL SELECT 'S06', 'NNSS Imeri', 'secondary', 'Imeri', 'Ondo'
    UNION ALL SELECT 'S07', 'NNSS Okura', 'secondary', 'Okura', 'Kogi'
    UNION ALL SELECT 'S08', 'NNSS Kuje', 'secondary', 'Kuje', 'FCT - Abuja'
    UNION ALL SELECT 'P01', 'NNPS Ojo', 'primary', 'Ojo', 'Lagos'
    UNION ALL SELECT 'P02', 'NNPS Mobil Road', 'primary', 'Apapa', 'Lagos'
    UNION ALL SELECT 'P03', 'NNPS Okokomaiko', 'primary', 'Okokomaiko', 'Lagos'
    UNION ALL SELECT 'P04', 'NNPS Calabar', 'primary', 'Calabar', 'Cross River'
    UNION ALL SELECT 'P05', 'NNPS Onne', 'primary', 'Onne', 'Rivers'
    UNION ALL SELECT 'P06', 'NNPS Borikiri', 'primary', 'Port Harcourt', 'Rivers'
    UNION ALL SELECT 'P07', 'NNPS Pathfinder', 'primary', 'Calabar', 'Cross River'
    UNION ALL SELECT 'P08', 'NNPS Oghara', 'primary', 'Oghara', 'Delta'
    UNION ALL SELECT 'P09', 'NNPS Kuje', 'primary', 'Kuje', 'FCT - Abuja'
  ) s
  LEFT JOIN ref_state r ON r.name = s.state;
