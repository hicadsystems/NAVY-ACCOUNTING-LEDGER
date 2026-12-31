// The demo's data and books, loaded in Node exactly as the demo runs them, with the app's own money and period.
const fs = require('node:fs');
const path = require('node:path');
const money = require('../../src/shared/money');
const period = require('../../src/shared/period');

const SCRIPTS = ['demo/00-data.js', 'demo/01-benefits.js', 'demo/02-school.js', 'demo/05-books.js', 'demo/06-benefit-sums.js', 'demo/07-print-data.js', 'demo/08-benefit-print.js', 'demo/09-school-sums.js', 'demo/09a-school-print.js'];
const NAMES = [
  'TODAY', 'USERS', 'RANKS', 'BANKS', 'CLASSES', 'FROM', 'throughIppis', 'partsOf', 'rankName', 'className', 'userName', 'sum', 'buildBook', 'classifyBatch', 'postingFor', 'postBatch',
  'postedLines', 'balances', 'balanceOf', 'totalUnder', 'trialBalance', 'history', 'surplus', 'sided', 'memberAccounts', 'statement', 'contributionMonth',
  'discrepancies', 'monthEndChecks', 'dashboardFigures', 'LOAN_TYPES', 'CLAIM_TYPES', 'loanType', 'claimType', 'rateOn', 'limitFor', 'loanTerms', 'loanSchedule', 'loanState', 'loanBalance', 'loanTests', 'loanAcct', 'applicationNo',
  'receivables', 'loanSummary', 'loanPosition', 'claimCalc', 'claimTests', 'claimPayees', 'claimPostings', 'paymentItems', 'paymentAmount', 'paymentCover', 'postPayment', 'reversePayment', 'postReceipt', 'postInvestEvent', 'placeInvestment', 'investLines', 'running', 'dueSoon',
  'simpleInterest', 'navipSchedule', 'balanceSheet', 'surplusStatement', 'headsAt', 'percentAsFactor', 'divideEven', 'testsFailed', 'voucherData', 'trialData', 'historyData', 'statementData', 'payrollData', 'discrepancyData',
  'claimSteps', 'loanApplicationData', 'loanApprovalData', 'scheduleData', 'receivablesData', 'batchData', 'claimVoucherData', 'claimCalcData', 'claimScheduleSheet', 'navipData', 'registerData', 'balanceSheetData', 'surplusPrintData', 'dmy', 'naira', 'memberName', 'memberFull',
  'SCHOOL_FUND', 'SCH_ACCT', 'claimAcct', 'studentName', 'studentById', 'schoolById', 'currentTerm', 'termAfter', 'owedOn', 'chargesWhere', 'chargeFigures', 'heldTotal', 'claimPaidOut', 'claimLeft', 'claimFree', 'deductionPlan',
  'batchLines', 'batchFigures', 'rowEffect', 'batchPosting', 'approveBatch', 'reverseUpload', 'approveClaim', 'reverseClaim', 'approveDeduction', 'reverseDeduction', 'movePlan', 'approveMove', 'parentProposals', 'schoolSummary', 'studentRecord', 'feeFor',
  'paymentScheduleData', 'schoolDiscrepancyData', 'defaultersData', 'claimReportData', 'claimSummaryData', 'nominalRollData', 'studentListData', 'studentRecordData', 'schoolFeesData', 'schoolSummaryData',
];

function loadData() {
  const source = SCRIPTS.map((file) => fs.readFileSync(path.join(__dirname, file), 'utf8')).join('\n');
  // eslint-disable-next-line no-new-func
  return new Function('money', 'period', `${source}\nreturn { ${NAMES.join(', ')} };`)(money, period);
}

module.exports = { loadData, money, period };
