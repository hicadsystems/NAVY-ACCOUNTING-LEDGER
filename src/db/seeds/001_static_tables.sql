-- The Static Tables' demo rows: Rank, State, Local Government and Relationship. Placeholder lists
-- until the old system's own are imported. Insert-only-missing and safe to rerun.
--
-- Rank holds 22 (docs/decisions/Answers.md, M3): the Navy's 20 in order, then Contract (21) and Retired (22). The old code names 17 of
-- the 20; Midshipman, Acting Sub-Lieutenant and Admiral of the Fleet are the usual names for the other three.

INSERT IGNORE INTO ref_rank (name, code, sort_order) VALUES
  ('Ordinary Seaman', 'OS', 1),
  ('Seaman', 'SM', 2),
  ('Able Seaman', 'AB', 3),
  ('Leading Seaman', 'LS', 4),
  ('Petty Officer', 'PO', 5),
  ('Warrant Officer', 'WO', 6),
  ('Master Warrant Officer', 'MWO', 7),
  ('Navy Warrant Officer', 'NWO', 8),
  ('Midshipman', 'MID', 9),
  ('Acting Sub-Lieutenant', 'ASLT', 10),
  ('Sub-Lieutenant', 'SLT', 11),
  ('Lieutenant', 'LT', 12),
  ('Lieutenant Commander', 'LCDR', 13),
  ('Commander', 'CDR', 14),
  ('Captain', 'CAPT', 15),
  ('Commodore', 'CDRE', 16),
  ('Rear Admiral', 'RADM', 17),
  ('Vice Admiral', 'VADM', 18),
  ('Admiral', 'ADM', 19),
  ('Admiral of the Fleet', 'AF', 20);

INSERT IGNORE INTO ref_rank (name, code, sort_order, amount_optional) VALUES
  ('Contract', 'CONTRACT', 21, 1),
  ('Retired', 'RETIRED', 22, 1);

INSERT IGNORE INTO ref_state (name, code, sort_order) VALUES
  ('Abia', 'AB', 1),
  ('Adamawa', 'AD', 2),
  ('Akwa Ibom', 'AK', 3),
  ('Anambra', 'AN', 4),
  ('Bauchi', 'BA', 5),
  ('Bayelsa', 'BY', 6),
  ('Benue', 'BE', 7),
  ('Borno', 'BO', 8),
  ('Cross River', 'CR', 9),
  ('Delta', 'DE', 10),
  ('Ebonyi', 'EB', 11),
  ('Edo', 'ED', 12),
  ('Ekiti', 'EK', 13),
  ('Enugu', 'EN', 14),
  ('FCT - Abuja', 'FC', 15),
  ('Gombe', 'GO', 16),
  ('Imo', 'IM', 17),
  ('Jigawa', 'JI', 18),
  ('Kaduna', 'KD', 19),
  ('Kano', 'KN', 20),
  ('Katsina', 'KT', 21),
  ('Kebbi', 'KE', 22),
  ('Kogi', 'KO', 23),
  ('Kwara', 'KW', 24),
  ('Lagos', 'LA', 25),
  ('Nasarawa', 'NA', 26),
  ('Niger', 'NI', 27),
  ('Ogun', 'OG', 28),
  ('Ondo', 'ON', 29),
  ('Osun', 'OS', 30),
  ('Oyo', 'OY', 31),
  ('Plateau', 'PL', 32),
  ('Rivers', 'RI', 33),
  ('Sokoto', 'SO', 34),
  ('Taraba', 'TA', 35),
  ('Yobe', 'YO', 36),
  ('Zamfara', 'ZA', 37);

-- A few local governments of each state (not the full list)
INSERT IGNORE INTO ref_local_government (state_id, name, sort_order)
SELECT id, 'Umuahia North', 1 FROM ref_state WHERE name = 'Abia'
UNION ALL SELECT id, 'Aba South', 2 FROM ref_state WHERE name = 'Abia'
UNION ALL SELECT id, 'Yola North', 1 FROM ref_state WHERE name = 'Adamawa'
UNION ALL SELECT id, 'Mubi North', 2 FROM ref_state WHERE name = 'Adamawa'
UNION ALL SELECT id, 'Uyo', 1 FROM ref_state WHERE name = 'Akwa Ibom'
UNION ALL SELECT id, 'Ikot Abasi', 2 FROM ref_state WHERE name = 'Akwa Ibom'
UNION ALL SELECT id, 'Eket', 3 FROM ref_state WHERE name = 'Akwa Ibom'
UNION ALL SELECT id, 'Awka South', 1 FROM ref_state WHERE name = 'Anambra'
UNION ALL SELECT id, 'Onitsha North', 2 FROM ref_state WHERE name = 'Anambra'
UNION ALL SELECT id, 'Nnewi North', 3 FROM ref_state WHERE name = 'Anambra'
UNION ALL SELECT id, 'Bauchi', 1 FROM ref_state WHERE name = 'Bauchi'
UNION ALL SELECT id, 'Katagum', 2 FROM ref_state WHERE name = 'Bauchi'
UNION ALL SELECT id, 'Yenagoa', 1 FROM ref_state WHERE name = 'Bayelsa'
UNION ALL SELECT id, 'Brass', 2 FROM ref_state WHERE name = 'Bayelsa'
UNION ALL SELECT id, 'Southern Ijaw', 3 FROM ref_state WHERE name = 'Bayelsa'
UNION ALL SELECT id, 'Makurdi', 1 FROM ref_state WHERE name = 'Benue'
UNION ALL SELECT id, 'Otukpo', 2 FROM ref_state WHERE name = 'Benue'
UNION ALL SELECT id, 'Gboko', 3 FROM ref_state WHERE name = 'Benue'
UNION ALL SELECT id, 'Maiduguri', 1 FROM ref_state WHERE name = 'Borno'
UNION ALL SELECT id, 'Biu', 2 FROM ref_state WHERE name = 'Borno'
UNION ALL SELECT id, 'Calabar Municipal', 1 FROM ref_state WHERE name = 'Cross River'
UNION ALL SELECT id, 'Calabar South', 2 FROM ref_state WHERE name = 'Cross River'
UNION ALL SELECT id, 'Ogoja', 3 FROM ref_state WHERE name = 'Cross River'
UNION ALL SELECT id, 'Warri South', 1 FROM ref_state WHERE name = 'Delta'
UNION ALL SELECT id, 'Oshimili South', 2 FROM ref_state WHERE name = 'Delta'
UNION ALL SELECT id, 'Sapele', 3 FROM ref_state WHERE name = 'Delta'
UNION ALL SELECT id, 'Abakaliki', 1 FROM ref_state WHERE name = 'Ebonyi'
UNION ALL SELECT id, 'Afikpo North', 2 FROM ref_state WHERE name = 'Ebonyi'
UNION ALL SELECT id, 'Oredo', 1 FROM ref_state WHERE name = 'Edo'
UNION ALL SELECT id, 'Etsako West', 2 FROM ref_state WHERE name = 'Edo'
UNION ALL SELECT id, 'Ado Ekiti', 1 FROM ref_state WHERE name = 'Ekiti'
UNION ALL SELECT id, 'Ikere', 2 FROM ref_state WHERE name = 'Ekiti'
UNION ALL SELECT id, 'Enugu North', 1 FROM ref_state WHERE name = 'Enugu'
UNION ALL SELECT id, 'Nsukka', 2 FROM ref_state WHERE name = 'Enugu'
UNION ALL SELECT id, 'Abuja Municipal (AMAC)', 1 FROM ref_state WHERE name = 'FCT - Abuja'
UNION ALL SELECT id, 'Bwari', 2 FROM ref_state WHERE name = 'FCT - Abuja'
UNION ALL SELECT id, 'Gwagwalada', 3 FROM ref_state WHERE name = 'FCT - Abuja'
UNION ALL SELECT id, 'Gombe', 1 FROM ref_state WHERE name = 'Gombe'
UNION ALL SELECT id, 'Akko', 2 FROM ref_state WHERE name = 'Gombe'
UNION ALL SELECT id, 'Owerri Municipal', 1 FROM ref_state WHERE name = 'Imo'
UNION ALL SELECT id, 'Orlu', 2 FROM ref_state WHERE name = 'Imo'
UNION ALL SELECT id, 'Dutse', 1 FROM ref_state WHERE name = 'Jigawa'
UNION ALL SELECT id, 'Hadejia', 2 FROM ref_state WHERE name = 'Jigawa'
UNION ALL SELECT id, 'Kaduna North', 1 FROM ref_state WHERE name = 'Kaduna'
UNION ALL SELECT id, 'Zaria', 2 FROM ref_state WHERE name = 'Kaduna'
UNION ALL SELECT id, 'Chikun', 3 FROM ref_state WHERE name = 'Kaduna'
UNION ALL SELECT id, 'Kano Municipal', 1 FROM ref_state WHERE name = 'Kano'
UNION ALL SELECT id, 'Nassarawa', 2 FROM ref_state WHERE name = 'Kano'
UNION ALL SELECT id, 'Gwale', 3 FROM ref_state WHERE name = 'Kano'
UNION ALL SELECT id, 'Katsina', 1 FROM ref_state WHERE name = 'Katsina'
UNION ALL SELECT id, 'Daura', 2 FROM ref_state WHERE name = 'Katsina'
UNION ALL SELECT id, 'Birnin Kebbi', 1 FROM ref_state WHERE name = 'Kebbi'
UNION ALL SELECT id, 'Argungu', 2 FROM ref_state WHERE name = 'Kebbi'
UNION ALL SELECT id, 'Lokoja', 1 FROM ref_state WHERE name = 'Kogi'
UNION ALL SELECT id, 'Idah', 2 FROM ref_state WHERE name = 'Kogi'
UNION ALL SELECT id, 'Okene', 3 FROM ref_state WHERE name = 'Kogi'
UNION ALL SELECT id, 'Ilorin West', 1 FROM ref_state WHERE name = 'Kwara'
UNION ALL SELECT id, 'Offa', 2 FROM ref_state WHERE name = 'Kwara'
UNION ALL SELECT id, 'Apapa', 1 FROM ref_state WHERE name = 'Lagos'
UNION ALL SELECT id, 'Ikeja', 2 FROM ref_state WHERE name = 'Lagos'
UNION ALL SELECT id, 'Ojo', 3 FROM ref_state WHERE name = 'Lagos'
UNION ALL SELECT id, 'Eti-Osa', 4 FROM ref_state WHERE name = 'Lagos'
UNION ALL SELECT id, 'Surulere', 5 FROM ref_state WHERE name = 'Lagos'
UNION ALL SELECT id, 'Lafia', 1 FROM ref_state WHERE name = 'Nasarawa'
UNION ALL SELECT id, 'Keffi', 2 FROM ref_state WHERE name = 'Nasarawa'
UNION ALL SELECT id, 'Chanchaga (Minna)', 1 FROM ref_state WHERE name = 'Niger'
UNION ALL SELECT id, 'Bida', 2 FROM ref_state WHERE name = 'Niger'
UNION ALL SELECT id, 'Abeokuta South', 1 FROM ref_state WHERE name = 'Ogun'
UNION ALL SELECT id, 'Ijebu Ode', 2 FROM ref_state WHERE name = 'Ogun'
UNION ALL SELECT id, 'Akure South', 1 FROM ref_state WHERE name = 'Ondo'
UNION ALL SELECT id, 'Ilaje', 2 FROM ref_state WHERE name = 'Ondo'
UNION ALL SELECT id, 'Osogbo', 1 FROM ref_state WHERE name = 'Osun'
UNION ALL SELECT id, 'Ife Central', 2 FROM ref_state WHERE name = 'Osun'
UNION ALL SELECT id, 'Ibadan North', 1 FROM ref_state WHERE name = 'Oyo'
UNION ALL SELECT id, 'Ogbomosho North', 2 FROM ref_state WHERE name = 'Oyo'
UNION ALL SELECT id, 'Jos North', 1 FROM ref_state WHERE name = 'Plateau'
UNION ALL SELECT id, 'Jos South', 2 FROM ref_state WHERE name = 'Plateau'
UNION ALL SELECT id, 'Port Harcourt', 1 FROM ref_state WHERE name = 'Rivers'
UNION ALL SELECT id, 'Obio/Akpor', 2 FROM ref_state WHERE name = 'Rivers'
UNION ALL SELECT id, 'Bonny', 3 FROM ref_state WHERE name = 'Rivers'
UNION ALL SELECT id, 'Sokoto North', 1 FROM ref_state WHERE name = 'Sokoto'
UNION ALL SELECT id, 'Wamakko', 2 FROM ref_state WHERE name = 'Sokoto'
UNION ALL SELECT id, 'Jalingo', 1 FROM ref_state WHERE name = 'Taraba'
UNION ALL SELECT id, 'Wukari', 2 FROM ref_state WHERE name = 'Taraba'
UNION ALL SELECT id, 'Damaturu', 1 FROM ref_state WHERE name = 'Yobe'
UNION ALL SELECT id, 'Potiskum', 2 FROM ref_state WHERE name = 'Yobe'
UNION ALL SELECT id, 'Gusau', 1 FROM ref_state WHERE name = 'Zamfara'
UNION ALL SELECT id, 'Kaura Namoda', 2 FROM ref_state WHERE name = 'Zamfara';

INSERT IGNORE INTO ref_relationship (name, code, sort_order) VALUES
  ('Spouse', 'SPS', 1),
  ('Father', 'FTH', 2),
  ('Mother', 'MTH', 3),
  ('Son', 'SON', 4),
  ('Daughter', 'DTR', 5),
  ('Brother', 'BRO', 6),
  ('Sister', 'SIS', 7),
  ('Uncle', 'UNC', 8),
  ('Aunt', 'AUN', 9),
  ('Cousin', 'CSN', 10),
  ('Guardian', 'GRD', 11);
