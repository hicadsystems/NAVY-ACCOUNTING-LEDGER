-- UP
-- A student whose claim is used up is Active and is charged from the next term that starts (the owner, 01/01/2027). The
-- program does it from now on when it posts the fee that takes the last of a claim; this does it once for the claims used up
-- before. One who left stays out, and no claim, charge or posting is changed. The reason is how the way back knows these lines.
INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'school_students', s.reg_number, JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'on_claim', 'to', 'active'), JSON_OBJECT('field', 'claim used up', 'from', NULL, 'to', c.number))
  FROM school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' WHERE s.status = 'on_claim' AND c.amount = c.used_before + c.paid_out ORDER BY s.id;
INSERT INTO school_student_events (student_id, kind, happened_on, what, reason)
SELECT s.id, 'claim', CURRENT_DATE, CONCAT('Claim ', c.number, ' used up: status changed from On Claim to Active'), 'The claim was used up before the program made the student Active for it'
  FROM school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' WHERE s.status = 'on_claim' AND c.amount = c.used_before + c.paid_out ORDER BY s.id;
UPDATE school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' SET s.status = 'active', s.version = s.version + 1
 WHERE s.status = 'on_claim' AND c.amount = c.used_before + c.paid_out;

-- DOWN
-- The version before knows a student with a used-up claim only as On Claim, so each such student who is Active is that again:
-- those this migration changed, whose line of history goes with it, and those the program changed since, who get a line of their own.
INSERT INTO audit_trail (username, action, table_name, record_id, changes)
SELECT 'SYSTEM', 'UPDATE', 'school_students', s.reg_number, JSON_ARRAY(JSON_OBJECT('field', 'status', 'from', 'active', 'to', 'on_claim'), JSON_OBJECT('field', 'claim used up', 'from', c.number, 'to', NULL))
  FROM school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' WHERE s.status = 'active' AND c.amount = c.used_before + c.paid_out ORDER BY s.id;
INSERT INTO school_student_events (student_id, kind, happened_on, what, reason)
SELECT s.id, 'claim', CURRENT_DATE, 'Status changed from Active to On Claim', 'The program went back to the version before'
  FROM school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' WHERE s.status = 'active' AND c.amount = c.used_before + c.paid_out
   AND NOT EXISTS (SELECT 1 FROM school_student_events e WHERE e.student_id = s.id AND e.kind = 'claim' AND e.reason = 'The claim was used up before the program made the student Active for it') ORDER BY s.id;
UPDATE school_students s JOIN school_claims c ON c.live_student_id = s.id AND c.status = 'granted' SET s.status = 'on_claim', s.version = s.version + 1
 WHERE s.status = 'active' AND c.amount = c.used_before + c.paid_out;
DELETE FROM school_student_events WHERE kind = 'claim' AND reason = 'The claim was used up before the program made the student Active for it';
