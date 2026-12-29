-- UP
-- The 22 ranks are payroll's own list (docs/PLAN.md, 29/12/2026): Trainee first and Cadet after the Master Warrant Officer, and neither an
-- Acting Sub-Lieutenant nor an Admiral of the Fleet. Payroll writes Lt/Cdr, so that code is LTCDR. A table that is still empty gets the
-- list from its seed. A rank somebody already has is never taken away.
INSERT INTO ref_rank (name, code, sort_order)
  SELECT v.name, v.code, v.sort_order FROM (SELECT 'Trainee' AS name, 'TRAINEE' AS code, 1 AS sort_order UNION ALL SELECT 'Cadet', 'CADET', 9) v
   WHERE EXISTS (SELECT 1 FROM ref_rank) AND NOT EXISTS (SELECT 1 FROM ref_rank r WHERE r.name = v.name OR r.code = v.code);
UPDATE ref_rank SET code = 'LTCDR' WHERE code = 'LCDR' AND name = 'Lieutenant Commander';
DELETE r FROM ref_rank r
 WHERE r.name IN ('Acting Sub-Lieutenant', 'Admiral of the Fleet')
   AND NOT EXISTS (SELECT 1 FROM members m WHERE m.rank_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM member_ranks k WHERE k.rank_id = r.id)
   AND NOT EXISTS (SELECT 1 FROM contribution_rates c WHERE c.rank_id = r.id);
UPDATE ref_rank r JOIN (
    SELECT 'Trainee' AS name, 1 AS n UNION ALL SELECT 'Ordinary Seaman', 2 UNION ALL SELECT 'Seaman', 3 UNION ALL SELECT 'Able Seaman', 4 UNION ALL SELECT 'Leading Seaman', 5
    UNION ALL SELECT 'Petty Officer', 6 UNION ALL SELECT 'Warrant Officer', 7 UNION ALL SELECT 'Master Warrant Officer', 8 UNION ALL SELECT 'Cadet', 9 UNION ALL SELECT 'Navy Warrant Officer', 10
    UNION ALL SELECT 'Midshipman', 11 UNION ALL SELECT 'Sub-Lieutenant', 12 UNION ALL SELECT 'Lieutenant', 13 UNION ALL SELECT 'Lieutenant Commander', 14 UNION ALL SELECT 'Commander', 15
    UNION ALL SELECT 'Captain', 16 UNION ALL SELECT 'Commodore', 17 UNION ALL SELECT 'Rear Admiral', 18 UNION ALL SELECT 'Vice Admiral', 19 UNION ALL SELECT 'Admiral', 20
  ) o ON o.name = r.name
   SET r.sort_order = o.n;

-- DOWN
UPDATE ref_rank SET code = 'LCDR' WHERE code = 'LTCDR' AND name = 'Lieutenant Commander';
