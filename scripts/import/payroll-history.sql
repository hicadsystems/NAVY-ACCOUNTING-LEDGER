-- What payroll took for NAVIP, the Dependant Fund, and the car and welfare loans, month by month (WP11). For MySQL.
-- It only reads. Run it once in each payroll class database of NAVY-PAYROLL (hicaddata, hicaddata1 to hicaddata5, or as they
-- are named there) and save each result as a CSV file with its headings. No name, no pay and no bank account is in it. The
-- files are confidential all the same: they hold service numbers and money.
SELECT * FROM (
  SELECT DATABASE() AS payroll, 'payroll' AS paid_by, h.his_empno AS service_number, h.his_year AS year, m.month AS month, h.his_type AS code,
         CASE m.month WHEN 1 THEN h.amtthismth1 WHEN 2 THEN h.amtthismth2 WHEN 3 THEN h.amtthismth3 WHEN 4 THEN h.amtthismth4 WHEN 5 THEN h.amtthismth5 WHEN 6 THEN h.amtthismth6 WHEN 7 THEN h.amtthismth7 WHEN 8 THEN h.amtthismth8 WHEN 9 THEN h.amtthismth9 WHEN 10 THEN h.amtthismth10 WHEN 11 THEN h.amtthismth11 WHEN 12 THEN h.amtthismth12 END AS amount,
         CASE m.month WHEN 1 THEN h.totamtpayable1 WHEN 2 THEN h.totamtpayable2 WHEN 3 THEN h.totamtpayable3 WHEN 4 THEN h.totamtpayable4 WHEN 5 THEN h.totamtpayable5 WHEN 6 THEN h.totamtpayable6 WHEN 7 THEN h.totamtpayable7 WHEN 8 THEN h.totamtpayable8 WHEN 9 THEN h.totamtpayable9 WHEN 10 THEN h.totamtpayable10 WHEN 11 THEN h.totamtpayable11 WHEN 12 THEN h.totamtpayable12 END AS payable,
         CASE m.month WHEN 1 THEN h.totpaidtodate1 WHEN 2 THEN h.totpaidtodate2 WHEN 3 THEN h.totpaidtodate3 WHEN 4 THEN h.totpaidtodate4 WHEN 5 THEN h.totpaidtodate5 WHEN 6 THEN h.totpaidtodate6 WHEN 7 THEN h.totpaidtodate7 WHEN 8 THEN h.totpaidtodate8 WHEN 9 THEN h.totpaidtodate9 WHEN 10 THEN h.totpaidtodate10 WHEN 11 THEN h.totpaidtodate11 WHEN 12 THEN h.totpaidtodate12 END AS paid_to_date,
         CASE m.month WHEN 1 THEN h.Initialloan1 WHEN 2 THEN h.Initialloan2 WHEN 3 THEN h.Initialloan3 WHEN 4 THEN h.Initialloan4 WHEN 5 THEN h.Initialloan5 WHEN 6 THEN h.Initialloan6 WHEN 7 THEN h.Initialloan7 WHEN 8 THEN h.Initialloan8 WHEN 9 THEN h.Initialloan9 WHEN 10 THEN h.Initialloan10 WHEN 11 THEN h.Initialloan11 WHEN 12 THEN h.Initialloan12 END AS initial_loan,
         CASE m.month WHEN 1 THEN h.nmth1 WHEN 2 THEN h.nmth2 WHEN 3 THEN h.nmth3 WHEN 4 THEN h.nmth4 WHEN 5 THEN h.nmth5 WHEN 6 THEN h.nmth6 WHEN 7 THEN h.nmth7 WHEN 8 THEN h.nmth8 WHEN 9 THEN h.nmth9 WHEN 10 THEN h.nmth10 WHEN 11 THEN h.nmth11 WHEN 12 THEN h.nmth12 END AS months
  FROM py_payhistory h
  CROSS JOIN (SELECT 1 AS month UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9 UNION ALL SELECT 10 UNION ALL SELECT 11 UNION ALL SELECT 12) m
  WHERE h.his_type IN ('PR308', 'PR317', 'PR305', 'PR315', 'PL306', 'PL318', 'PL322', 'PL311', 'PL312', 'PL319')
  UNION ALL
  SELECT DATABASE(), 'ippis', i.numb, CAST(LEFT(i.period, 4) AS UNSIGNED), CAST(RIGHT(i.period, 2) AS UNSIGNED), i.Type, i.bpm, NULL, NULL, NULL, NULL
  FROM py_ipis_payhistory i
  WHERE i.Type IN ('PR308', 'PR317', 'PR305', 'PR315', 'PL306', 'PL318', 'PL322', 'PL311', 'PL312', 'PL319')
) x
WHERE x.amount <> 0
ORDER BY x.service_number, x.year, x.month, x.code;
