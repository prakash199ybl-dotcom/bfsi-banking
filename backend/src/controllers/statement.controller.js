const statementService = require('../services/statement.service');

async function download(req, res, next) {
  try {
    const { account_id, from, to, format } = req.validatedQuery;
    const statement = await statementService.build(req.user.id, { account_id, from, to });

    const start = new Date(statement.period.from).toISOString().slice(0, 10);
    const end = new Date(statement.period.to).toISOString().slice(0, 10);
    const filename = `statement-${statement.account.number}-${start}-${end}`;

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
      return res.send(statementService.toCsv(statement));
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
    return statementService.streamPdf(statement, res);
  } catch (err) {
    return next(err);
  }
}

module.exports = { download };
