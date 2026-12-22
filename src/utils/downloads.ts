import { VocabItem } from '../data/vocab';
import { GrammarModule } from '../data/grammar';
import { DailySentenceItem, SENTENCE_LEVEL_META } from '../data/dailySentences';
import { PersistedState } from '../store/useLearningStore';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsvCell(val: string): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getWordStatusLabel(korean: string, state: PersistedState): string {
  if (state.mastered.includes(korean)) return '已掌握';
  if (state.hard.includes(korean)) return '生词本';
  if (state.done.includes(korean)) return '巩固中';
  return '未学习';
}

export function downloadVocabCsv(
  items: VocabItem[],
  state: PersistedState,
  label: string
): void {
  const header = ['序号', '韩语单词', '中文释义', '汉字词源', '所属分类', '词汇级别', '掌握状态', '我的助记笔记'];
  const rows = items.map((w, idx) => [
    String(idx + 1),
    w.korean,
    w.meaning,
    w.hanja || '',
    w.category,
    w.level === 'TOPIK4' ? 'TOPIK 4 进阶' : '基础核心',
    getWordStatusLabel(w.korean, state),
    state.notes[w.korean] || '',
  ]);

  const csv =
    '\uFEFF' +
    [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerDownload(
    csv,
    `墨墨韩语-${label}-${items.length}词-${dateStr}.csv`,
    'text/csv;charset=utf-8'
  );
}

export function downloadAnkiTsv(
  items: VocabItem[],
  state: PersistedState,
  label: string
): void {
  const lines = [
    '#separator:tab',
    '#html:false',
    '#columns:Korean\tMeaning\tHanja\tCategory\tNote',
    ...items.map((w) => {
      const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ');
      return [
        clean(w.korean),
        clean(w.meaning),
        clean(w.hanja || ''),
        clean(w.category),
        clean(state.notes[w.korean] || ''),
      ].join('\t');
    }),
  ];
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerDownload(
    '\uFEFF' + lines.join('\r\n'),
    `墨墨韩语-Anki卡片-${label}-${items.length}词-${dateStr}.txt`,
    'text/plain;charset=utf-8'
  );
}

export function downloadPrintableVocabHtml(
  items: VocabItem[],
  state: PersistedState,
  label: string
): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  const rowsHtml = items
    .map(
      (w, idx) => `
      <tr>
        <td class="num">${idx + 1}</td>
        <td class="kr">${escapeHtml(w.korean)}</td>
        <td class="cn">
          <span>${escapeHtml(w.meaning)}</span>
          ${w.hanja ? `<span class="hj">${escapeHtml(w.hanja)}</span>` : ''}
          ${state.notes[w.korean] ? `<div class="note">笔记：${escapeHtml(state.notes[w.korean])}</div>` : ''}
        </td>
        <td class="cat">${escapeHtml(w.category)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>墨墨韩语离线单词表 · ${escapeHtml(label)} (${items.length}词)</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #F4F6F8; color: #1F2329; font-family: "PingFang SC","Apple SD Gothic Neo","Malgun Gothic","Microsoft YaHei",sans-serif; }
  .sheet { max-width: 960px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 28px; box-shadow: 0 2px 12px rgba(0,0,0,.05); }
  .top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2px solid #16B586; padding-bottom: 14px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 22px; color: #0B7C5B; }
  .sub { font-size: 13px; color: #646A73; margin-top: 4px; }
  .tools { display: flex; gap: 8px; }
  button { cursor: pointer; border: 1px solid #D1F5E7; background: #ECFBF5; color: #0B7C5B; font-weight: 600; font-size: 13px; padding: 8px 14px; border-radius: 10px; }
  button.primary { background: #16B586; border-color: #16B586; color: #fff; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; background: #F4F8F6; color: #0B624A; padding: 10px 8px; border-bottom: 1px solid #DDE5E2; font-size: 12px; }
  td { padding: 9px 8px; border-bottom: 1px solid #F0F2F5; vertical-align: top; }
  .num { width: 48px; color: #8F959E; font-variant-numeric: tabular-nums; }
  .kr { font-weight: 700; font-size: 16px; width: 26%; color: #1F2329; }
  .cn { width: 48%; }
  .hj { display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #ECFBF5; color: #0B7C5B; font-size: 11px; }
  .note { margin-top: 3px; font-size: 12px; color: #646A73; }
  .cat { color: #8F959E; font-size: 12px; white-space: nowrap; }
  body.hide-cn .cn span, body.hide-cn .cn .note { color: transparent !important; background: #E9EDF1 !important; border-radius: 4px; user-select: none; }
  @media print {
    body { background: #fff; padding: 0; }
    .sheet { box-shadow: none; padding: 0; max-width: none; }
    .tools { display: none; }
  }
</style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <h1>한 墨墨韩语离线单词本 · ${escapeHtml(label)}</h1>
        <div class="sub">共 ${items.length} 个不重复词条 · 导出日期 ${dateStr} · 支持断网打开与打印</div>
      </div>
      <div class="tools">
        <button onclick="document.body.classList.toggle('hide-cn')">遮挡 / 显示中文自测</button>
        <button class="primary" onclick="window.print()">打印 / 存为 PDF</button>
      </div>
    </div>
    <table>
      <thead>
        <tr><th>#</th><th>韩语</th><th>中文释义 & 汉字词</th><th>分类</th></tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>
</body>
</html>`;

  triggerDownload(
    html,
    `墨墨韩语-离线单词本-${label}-${items.length}词-${dateStr}.html`,
    'text/html;charset=utf-8'
  );
}

export function downloadGrammarMarkdown(modules: GrammarModule[]): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    '# 墨墨韩语 · 完整韩语语法教学手册（入门 → TOPIK 4）',
    '',
    `> 导出日期：${dateStr} · 共 ${modules.length} 大进阶模块`,
    '',
  ];

  for (const mod of modules) {
    lines.push(`## ${mod.title}（${mod.level}）`);
    lines.push(`*${mod.subtitle}*`);
    lines.push('');
    for (const l of mod.lessons) {
      lines.push(`### ${l.pattern} — ${l.title} [${l.level}]`);
      lines.push(`- **接续规则**：${l.connection}`);
      lines.push(`- **核心讲解**：${l.explanation}`);
      if (l.compare) lines.push(`- **辨析注意**：${l.compare}`);
      lines.push('- **地道例句**：');
      for (const ex of l.examples) {
        lines.push(`  - ${ex.kr} — ${ex.cn}`);
      }
      lines.push('');
    }
  }

  triggerDownload(
    '\uFEFF' + lines.join('\n'),
    `墨墨韩语-完整语法教学手册-${dateStr}.md`,
    'text/markdown;charset=utf-8'
  );
}

export function downloadPrintableGrammarHtml(modules: GrammarModule[]): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  const totalLessons = modules.reduce((s, m) => s + m.lessons.length, 0);

  const tocHtml = modules
    .map(
      (m) =>
        `<a class="toc-item" href="#${escapeHtml(m.id)}"><strong>${escapeHtml(
          m.title
        )}</strong><span>${m.lessons.length} 节 · ${escapeHtml(m.level)}</span></a>`
    )
    .join('');

  const bodyHtml = modules
    .map(
      (m) => `
      <section id="${escapeHtml(m.id)}" class="mod">
        <div class="mod-head">
          <h2>${escapeHtml(m.title)}</h2>
          <span class="badge">${escapeHtml(m.level)}</span>
        </div>
        <p class="mod-sub">${escapeHtml(m.subtitle)}</p>
        ${m.lessons
          .map(
            (l, idx) => `
          <article class="lesson">
            <div class="l-head">
              <span class="l-num">${m.order}.${idx + 1}</span>
              <span class="l-pat">${escapeHtml(l.pattern)}</span>
              <span class="l-title">${escapeHtml(l.title)}</span>
            </div>
            <div class="row"><strong>接续：</strong>${escapeHtml(l.connection)}</div>
            <div class="row"><strong>讲解：</strong>${escapeHtml(l.explanation)}</div>
            ${l.compare ? `<div class="cmp"><strong>易混辨析：</strong>${escapeHtml(l.compare)}</div>` : ''}
            <div class="exs">
              ${l.examples
                .map(
                  (ex) =>
                    `<div class="ex"><div class="ex-kr">${escapeHtml(ex.kr)}</div><div class="ex-cn">${escapeHtml(ex.cn)}</div></div>`
                )
                .join('')}
            </div>
          </article>`
          )
          .join('')}
      </section>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>墨墨韩语 · 完整韩语语法教学手册（${totalLessons}讲）</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 24px; background: #F4F6F8; color: #1F2329; font-family: "PingFang SC","Apple SD Gothic Neo","Malgun Gothic","Microsoft YaHei",sans-serif; line-height: 1.6; }
  .wrap { max-width: 900px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 32px; box-shadow: 0 2px 14px rgba(0,0,0,.05); }
  .header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 2px solid #16B586; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 24px; color: #0B7C5B; }
  .sub { font-size: 13px; color: #646A73; margin-top: 4px; }
  .print-btn { cursor: pointer; border: 0; background: #16B586; color: #fff; font-weight: 600; font-size: 13px; padding: 9px 16px; border-radius: 10px; }
  .toc { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; margin-bottom: 28px; }
  .toc-item { display: flex; flex-direction: column; padding: 10px 12px; border: 1px solid #E5E9EF; border-radius: 10px; text-decoration: none; color: #1F2329; font-size: 13px; }
  .toc-item span { font-size: 11px; color: #16B586; margin-top: 2px; }
  .mod { margin-top: 32px; }
  .mod-head { display: flex; align-items: center; gap: 10px; }
  .mod-head h2 { margin: 0; font-size: 19px; color: #0B624A; }
  .badge { background: #ECFBF5; color: #0B7C5B; font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 99px; }
  .mod-sub { margin: 4px 0 14px; font-size: 13px; color: #646A73; }
  .lesson { border: 1px solid #ECEFF2; border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; page-break-inside: avoid; }
  .l-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin-bottom: 8px; }
  .l-num { font-size: 12px; font-weight: 700; color: #16B586; background: #ECFBF5; padding: 1px 7px; border-radius: 6px; }
  .l-pat { font-size: 17px; font-weight: 700; color: #1F2329; }
  .l-title { font-size: 14px; color: #0B7C5B; font-weight: 600; }
  .row { font-size: 13px; margin: 4px 0; color: #374151; }
  .cmp { margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: #FFFBEB; border: 1px solid #FDE68A; font-size: 12.5px; color: #92400E; }
  .exs { margin-top: 8px; padding-top: 8px; border-top: 1px dashed #E5E9EF; display: flex; flex-direction: column; gap: 6px; }
  .ex-kr { font-size: 14px; font-weight: 600; color: #1F2329; }
  .ex-cn { font-size: 12.5px; color: #646A73; }
  @media print { body { background: #fff; padding: 0; } .wrap { box-shadow: none; padding: 0; } .print-btn { display: none; } }
</style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1>한 墨墨韩语 · 完整韩语语法教学手册</h1>
        <div class="sub">入门 → TOPIK 4 全覆盖（${modules.length} 大模块 · ${totalLessons} 讲核心语法 + 音变活变）· ${dateStr}</div>
      </div>
      <button class="print-btn" onclick="window.print()">打印 / 另存为 PDF</button>
    </div>
    <div class="toc">${tocHtml}</div>
    ${bodyHtml}
  </div>
</body>
</html>`;

  triggerDownload(
    html,
    `墨墨韩语-完整语法教学手册-${totalLessons}讲-${dateStr}.html`,
    'text/html;charset=utf-8'
  );
}

export function downloadJsonBackup(jsonContent: string): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerDownload(
    jsonContent,
    `墨墨韩语-学习进度备份-${dateStr}.json`,
    'application/json;charset=utf-8'
  );
}

export function downloadDailySentencesCsv(
  items: DailySentenceItem[],
  doneIds: string[]
): void {
  const doneSet = new Set(doneIds);
  const header = ['序号', '等级', '主题', '韩语原句', '中文释义', '核心语法', '用法解析', '核心词', '打卡状态'];
  const rows = items.map((s, idx) => [
    String(idx + 1),
    SENTENCE_LEVEL_META[s.level].label,
    s.topic,
    s.kr,
    s.zh,
    s.grammar,
    s.note,
    (s.keyWords || []).join(' / '),
    doneSet.has(s.id) ? '已打卡' : '未打卡',
  ]);
  const csv =
    '\uFEFF' +
    [header, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  const dateStr = new Date().toISOString().slice(0, 10);
  triggerDownload(
    csv,
    `墨墨韩语-每日精读短句-${items.length}句-${dateStr}.csv`,
    'text/csv;charset=utf-8'
  );
}
