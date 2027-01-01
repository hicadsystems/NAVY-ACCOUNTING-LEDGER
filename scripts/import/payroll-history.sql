-- What the old payroll took for NAVIP, the Dependant Fund, and the car and welfare loans, month by month (WP11).
-- It only reads. Run it once in each payroll database of the old system (SQL Server) and save each result as a CSV
-- file with its headings. No name, no pay and no bank account is in it. The files are confidential all the same: they
-- hold service numbers and money.
SET NOCOUNT ON;
SELECT DB_NAME() AS payroll, h.his_empno AS service_number, h.his_year AS year, m.month, h.his_type AS code,
       m.amount, m.payable, m.paid_to_date, m.initial_loan, m.months
FROM dbo.py_payhistory h
CROSS APPLY (VALUES
  (1, h.amtthismth1, h.totamtpayable1, h.totpaidtodate1, h.Initialloan1, h.nmth1),
  (2, h.amtthismth2, h.totamtpayable2, h.totpaidtodate2, h.Initialloan2, h.nmth2),
  (3, h.amtthismth3, h.totamtpayable3, h.totpaidtodate3, h.Initialloan3, h.nmth3),
  (4, h.amtthismth4, h.totamtpayable4, h.totpaidtodate4, h.Initialloan4, h.nmth4),
  (5, h.amtthismth5, h.totamtpayable5, h.totpaidtodate5, h.Initialloan5, h.nmth5),
  (6, h.amtthismth6, h.totamtpayable6, h.totpaidtodate6, h.Initialloan6, h.nmth6),
  (7, h.amtthismth7, h.totamtpayable7, h.totpaidtodate7, h.Initialloan7, h.nmth7),
  (8, h.amtthismth8, h.totamtpayable8, h.totpaidtodate8, h.Initialloan8, h.nmth8),
  (9, h.amtthismth9, h.totamtpayable9, h.totpaidtodate9, h.Initialloan9, h.nmth9),
  (10, h.amtthismth10, h.totamtpayable10, h.totpaidtodate10, h.Initialloan10, h.nmth10),
  (11, h.amtthismth11, h.totamtpayable11, h.totpaidtodate11, h.Initialloan11, h.nmth11),
  (12, h.amtthismth12, h.totamtpayable12, h.totpaidtodate12, h.Initialloan12, h.nmth12)
) m (month, amount, payable, paid_to_date, initial_loan, months)
WHERE h.his_type IN ('PR308', 'PR317', 'PR305', 'PR315', 'PL306', 'PL318', 'PL322', 'PL311', 'PL312', 'PL319')
  AND m.amount <> 0
ORDER BY h.his_empno, h.his_year, m.month, h.his_type;
