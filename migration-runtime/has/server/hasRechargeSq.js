const fs = require('node:fs/promises');
const path = require('node:path');
const {reportMonth} = require('./hasReportCalendar');

const templatePath = path.join(__dirname, '../resources/has-report-templates/rechargeable-sq-2026.xlsx');
const roles = ['Agent', 'CLC', 'Supervisor', 'Duty Manager'];
const labels = ['CSA Agent', 'CLC', 'SUPERVISOR', 'DUTY MANAGER'];
const categories = ['ST', 'T5', 'DT', 'TRAIN'];
const isSQ = scope => scope?.station === 'LAX' && scope?.account === 'SQ';
const column = index => String.fromCharCode(65 + index);
const aliases = Object.fromEntries([9, 10, 12, 13].flatMap(row =>
  [['Q', 'M'], ['T', 'P'], ['W', 'S']].map(([target, source]) => [target + row, source + row])
));
const escapeXml = value => String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'}[char]));

function normalize(saved) {
  if (saved.sqFormatVersion === 1) return saved;
  const formats = source => Object.fromEntries(Object.entries(source || {}).map(([address, format]) => {
    const match = /^([F-N])(2[3-9]|[3-5][0-9])$/.exec(address);
    if (!match) return [address, format];
    return [(match[1] === 'N' ? 'R' : String.fromCharCode(match[1].charCodeAt(0) + 4)) + match[2], format];
  }));
  return {...saved, sqFormatVersion:1, entries:(saved.entries || []).map(entry => ({...entry, formats:formats(entry.formats)}))};
}

function hourIndex(line) {
  return roles.indexOf(line.role) * categories.length + categories.indexOf(line.category);
}

function totals(entries) {
  const result = {};
  for (const entry of entries) {
    result[entry.day] ??= Array(16).fill(0);
    for (const line of entry.lines) result[entry.day][hourIndex(line)] += line.hours;
  }
  return result;
}

// Excel converted the supplied workbook. Edit only cell contents in that package
// so the original style IDs, merges, conditional formats and print settings survive.
function patchCells(xml, changes) {
  const remaining = new Map(Object.entries(changes));
  const updated = xml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (cell, attributes, contents = '') => {
    const address = /\br="([A-Z]+\d+)"/.exec(attributes)?.[1];
    if (!remaining.has(address)) return cell;
    const value = remaining.get(address);
    remaining.delete(address);
    const attrs = attributes.replace(/\s+t="[^"]*"/g, '');
    if (value == null || value === '') return `<c${attrs}/>`;
    if (typeof value === 'number') return `<c${attrs}><v>${value}</v></c>`;
    if (typeof value === 'string') return `<c${attrs} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
    const formula = value.formula ? `<f>${escapeXml(value.formula)}</f>` : contents.match(/<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/)?.[0];
    if (!formula) throw Error(`SQ template formula missing at ${address}`);
    return `<c${attrs}>${formula}<v>${value.result}</v></c>`;
  });
  if (remaining.size) throw Error(`SQ template cells missing: ${[...remaining.keys()].join(', ')}`);
  return updated;
}

function dailyValues(entry, date, flight, fields, scheduledTimes, dayScheduledTimes) {
  const {withScheduledTimes, rowRemark} = require('./hasRecharge');
  const detail = entry ? withScheduledTimes(entry, scheduledTimes, dayScheduledTimes).fields : {};
  const values = {B7:'SQ - LAX', F7:date, B9:detail.B9 || entry?.flight || flight || null};
  for (const address of fields) {
    if (address === 'B9') continue;
    const target = Object.keys(aliases).find(key => aliases[key] === address) || address;
    values[target] = detail[address] || null;
  }
  values.A16 = entry?.reason || null;
  const hours = Array(16).fill(0);
  for (const row of entry?.rows || []) {
    values['A' + row.row] = row.name;
    values['R' + row.row] = rowRemark(entry, row.reason);
  }
  for (const [index, line] of (entry?.lines || []).entries()) {
    const row = line.row ?? 23 + index;
    const hour = hourIndex(line);
    values['A' + row] = line.name;
    values[column(hour + 1) + row] = line.hours;
    values['R' + row] = rowRemark(entry, line.reason || entry.rows?.find(item => item.row === row)?.reason);
    hours[hour] += line.hours;
  }
  for (const [index, result] of hours.entries()) values[column(index + 1) + '60'] = {result};
  return values;
}

function pages(entry) {
  const legacyRow = item => item.row === 59;
  if (!entry.lines.some(legacyRow) && !entry.rows?.some(legacyRow)) return [entry];
  return [
    {...entry, lines:entry.lines.filter(item => !legacyRow(item)), rows:(entry.rows || []).filter(item => !legacyRow(item))},
    {...entry, lines:entry.lines.filter(legacyRow).map(item => ({...item, row:23})), rows:(entry.rows || []).filter(legacyRow).map(item => ({...item, row:23}))}
  ];
}

async function exportWorkbook(month, entries, dayFlights, fields, scheduledTimes, dayScheduledTimes) {
  const Zip = require('jszip');
  const zip = await Zip.loadAsync(await fs.readFile(templatePath));
  const read = name => zip.file(name).async('string');
  const {year, month:m} = reportMonth(month);
  const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const daily = totals(entries);
  const summary = {C4:'SQ - LAX', C5:`${m}/${year}`};
  let book = await read('xl/workbook.xml');
  let relations = await read('xl/_rels/workbook.xml.rels');
  let contentTypes = await read('[Content_Types].xml');
  let sheetCount = 32;
  let highestSheetId = Math.max(...[...book.matchAll(/<sheet\b[^>]*\bsheetId="(\d+)"/g)].map(match => Number(match[1])));

  for (let day = 1; day <= 31; day++) {
    const sheetPath = `xl/worksheets/sheet${day + 1}.xml`;
    const template = await read(sheetPath);
    const entriesForDay = entries.filter(entry => entry.day === day);
    const forms = entriesForDay.flatMap(pages);
    const flight = dayFlights[day] ?? [...new Set(entriesForDay.map(entry => entry.flight).filter(Boolean))].join('/');
    const serial = day <= last ? Date.UTC(year, m - 1, day) / 86400000 + 25569 : null;
    summary['B' + (day + 11)] = flight || null;
    zip.file(sheetPath, patchCells(template, dailyValues(forms[0], serial, flight, fields, scheduledTimes, dayScheduledTimes)));
    const names = [String(day)];
    for (const [index, form] of forms.slice(1).entries()) {
      const name = `${day}-${index + 2}`;
      const id = ++sheetCount;
      const sheetId = ++highestSheetId;
      const relationship = `rIdSq${id}`;
      names.push(name);
      zip.file(`xl/worksheets/sheet${id}.xml`, patchCells(template, dailyValues(form, serial, flight, fields, scheduledTimes, dayScheduledTimes)));
      book = book.replace('</sheets>', `<sheet name="${name}" sheetId="${sheetId}" r:id="${relationship}"/></sheets>`);
      book = book.replace('</definedNames>', `<definedName name="_xlnm.Print_Area" localSheetId="${id - 1}">'${name}'!$A$1:$W$74</definedName></definedNames>`);
      relations = relations.replace('</Relationships>', `<Relationship Id="${relationship}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${id}.xml"/></Relationships>`);
      contentTypes = contentTypes.replace('</Types>', `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    }
    for (let index = 0; index < 16; index++) {
      const result = daily[day]?.[index] || 0;
      const formula = names.length > 1 ? `SUM(${names.map(name => `'${name}'!${column(index + 1)}60`).join(',')})` : undefined;
      summary[column(index + 2) + (day + 11)] = {result, formula};
    }
  }
  for (let index = 0; index < 16; index++) {
    summary[column(index + 2) + '45'] = {result:Object.values(daily).reduce((sum, hours) => sum + hours[index], 0)};
  }
  zip.file('xl/worksheets/sheet1.xml', patchCells(await read('xl/worksheets/sheet1.xml'), summary));
  zip.file('xl/workbook.xml', book);
  zip.file('xl/_rels/workbook.xml.rels', relations);
  zip.file('[Content_Types].xml', contentTypes);
  return zip.generateAsync({type:'nodebuffer', compression:'DEFLATE'});
}

module.exports = {isSQ, roles, labels, aliases, totals, normalize, templatePath, exportWorkbook};
