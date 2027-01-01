-- UP
-- The old books leave blank, for many students, the sex, the age and the day they started. Such a student comes in without
-- them, and the pages say Not Given until a person fills them in. Only the load of the old books writes a blank: the page for
-- a new student and New Student Upload ask for everything, as before. What is given is still checked as it was.
ALTER TABLE school_students
  DROP CHECK ck_school_students_age,
  MODIFY gender ENUM('female','male') NULL COMMENT 'NULL: the old books do not say',
  MODIFY enrolled_on DATE NULL COMMENT 'NULL: the old books do not say',
  ADD CONSTRAINT ck_school_students_age CHECK ((birth_date IS NOT NULL AND age_given IS NULL AND age_given_on IS NULL) OR (birth_date IS NULL AND (age_given IS NULL) = (age_given_on IS NULL)));

-- DOWN
-- Refused, and nothing changed, while a student lacks one of them.
ALTER TABLE school_students
  DROP CHECK ck_school_students_age,
  MODIFY gender ENUM('female','male') NOT NULL,
  MODIFY enrolled_on DATE NOT NULL,
  ADD CONSTRAINT ck_school_students_age CHECK ((birth_date IS NOT NULL AND age_given IS NULL AND age_given_on IS NULL) OR (birth_date IS NULL AND age_given IS NOT NULL AND age_given_on IS NOT NULL));
