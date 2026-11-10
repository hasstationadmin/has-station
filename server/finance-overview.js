// Saved drafts and formal submissions have deliberately different meanings.
export function financeOverview(db, month) {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw Object.assign(Error('Choose a valid month.'), {status:400});
  const rows = db.prepare("SELECT scope,kind,json_extract(data,'$.revision') AS revision,json_extract(data,'$.updatedAt') AS updatedAt FROM has_reports WHERE month=? AND kind IN ('da','wwh','rechargeable')").all(month);
  return {month, submissionTracking:false, reports:rows.map(row=>({...row, scope:JSON.parse(row.scope), submission:null}))};
}
