// Export packaging: Outlook-ready HTML + _files folders (lite and HD-optional), hosted templates with
// {{ASSET_BASE_URL}} placeholders, flat email-assets folder, 2x static PNGs, installer .bat, README.
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import { FONT_CSS } from '../shared/fonts-data.js';
import { renderSignature, buildHostedTemplates, motionSpec } from '../shared/templates.js';
import { CANVAS } from '../shared/presets.js';
import { slugify, fileBase } from './util.js';
import { ensureIcons } from './icons.js';
import { ensurePanel, ensureStatic, panelKey, panelFile } from './render.js';

const read = (p) => fs.readFile(p);

function batFile(base, name) {
  const label = String(name || base).replace(/[^A-Za-z0-9 .-]/g, '').trim() || base.replace(/-/g, ' ');
  const lines = [
    '@echo off',
    'setlocal',
    'set "SRC=%~dp0outlook\\"',
    'set "DEST=%APPDATA%\\Microsoft\\Signatures"',
    'if not exist "%DEST%" mkdir "%DEST%"',
    `for %%F in (${base}-New ${base}-Reply) do (`,
    '  if exist "%DEST%\\%%F_files" rmdir /S /Q "%DEST%\\%%F_files"',
    ')',
    `for %%F in (${base}-New ${base}-Reply) do (`,
    '  copy /Y "%SRC%%%F.htm" "%DEST%\\%%F.htm" >nul',
    '  xcopy /E /I /Y /Q "%SRC%%%F_files" "%DEST%\\%%F_files\\" >nul',
    ')',
    'echo.',
    `echo  ${label} signatures installed to:`,
    'echo  %DEST%',
    'echo.',
    'echo  Now open Outlook: File ^> Options ^> Mail ^> Signatures',
    `echo  - New messages:      ${base}-New`,
    `echo  - Replies/forwards:  ${base}-Reply`,
    'echo.',
    'pause',
    ''
  ];
  return lines.join('\r\n');
}

function readme(cfg, { base, slug, date }) {
  const t = cfg.text;
  return [
    'SealCraft Studio — animated email signature package',
    '=====================================================',
    '',
    `Signer:   ${t.name}${t.badge ? ' [' + t.badge + ']' : ''}`,
    `Role:     ${t.role}`,
    `Created:  ${date}`,
    `Files:    ${base}-New / ${base}-Reply  (Outlook)   ·   ${slug}-newmail / ${slug}-reply  (hosted + email assets)`,
    '',
    'WHAT IS INSIDE',
    '--------------',
    'outlook/                     Classic Outlook for Windows (copy these into your Signatures folder).',
    `  ${base}-New.htm            New messages signature (1228 x 174 px card, animated seal + live HTML text).`,
    `  ${base}-New_files/         Panel GIF (1x, 232 x 174) and PNG icons used by the New signature.`,
    `  ${base}-Reply.htm          Replies & forwards signature (880 x 176 px card).`,
    `  ${base}-Reply_files/       Panel GIF (1x, 200 x 176) and PNG icons used by the Reply signature.`,
    '  HD-optional/               Same two signatures, but with the HD 1.5x panel GIF (sharper on high-DPI screens).',
    'hosted/                      HTML for webmail / hosted signature services (Gmail, Outlook 365, email platforms).',
    `  ${slug}-newmail.htm        Uses {{ASSET_BASE_URL}} placeholders instead of bundled files.`,
    `  ${slug}-reply.htm`,
    '  asset-urls.txt             Every asset URL that must be reachable after you replace {{ASSET_BASE_URL}}.',
    'email-assets/                Flat folder for uploading to an email platform or ESP (HD + lite GIFs, stills, icons).',
    'static/                      High-resolution static PNGs for print, documents or non-animated email.',
    `  ${slug}-newmail.png        ${CANVAS.big.W * 2} x ${CANVAS.big.H * 2} px (2x).`,
    `  ${slug}-reply.png          ${CANVAS.small.W * 2} x ${CANVAS.small.H * 2} px (2x).`,
    'signature.json               The full design configuration (re-import it in SealCraft Studio to keep editing).',
    '',
    'OPTION A — INSTALL IN CLASSIC OUTLOOK ON WINDOWS (easiest)',
    '----------------------------------------------------------',
    '1. Unzip this package to a folder.',
    `2. Double-click  Install-${base}-Signatures.bat`,
    '   It copies the signature files to  %APPDATA%\\Microsoft\\Signatures',
    '3. Open Outlook: File > Options > Mail > Signatures',
    `   - New messages:      ${base}-New`,
    `   - Replies/forwards:  ${base}-Reply`,
    '4. Click OK. Compose a new email to see the animated seal.',
    '',
    'OPTION B — MANUAL INSTALL (Outlook for Windows or Mac)',
    '------------------------------------------------------',
    'Windows:  copy outlook\\' + base + '-New.htm and outlook\\' + base + '-New_files (and the Reply pair) into',
    '          %APPDATA%\\Microsoft\\Signatures',
    'Mac:      copy the same files into  ~/Library/Group Containers/UBF8T346G9.Office/Outlook/Outlook 15 Profiles/Main Profile/Signatures/',
    'Then pick the signature under Outlook > Settings > Mail > Signatures.',
    '',
    'Want the sharper HD seal? Copy the files from outlook\\HD-optional\\ instead of outlook\\ (same names, 1.5x GIF).',
    'Note: desktop Outlook ignores embedded web fonts, so text renders in Segoe UI / Georgia there; in browsers,',
    'webmail and mobile mail the embedded Sora + DM Serif Display fonts are used.',
    '',
    'OPTION C — HOSTED / WEBMAIL TEMPLATES',
    '--------------------------------------',
    '1. Upload everything in email-assets/ to any HTTPS host or CDN (or email platform image library).',
    '2. Decide your public base URL, e.g.  https://assets.example.com/signatures',
    '3. In hosted/' + slug + '-newmail.htm and ' + slug + '-reply.htm replace every {{ASSET_BASE_URL}}',
    '   with that base URL (see asset-urls.txt for the full list of expected URLs).',
    '4. Paste the resulting HTML into your signature editor (Gmail: paste into the signature box using',
    '   HTML paste / template tools; Outlook 365 web; Zoho, HubSpot, Mailchimp, SendGrid etc.).',
    '   The GIFs animate in every client that supports animated GIFs; static PNGs are included for those that do not.',
    '',
    'The seal panel is an animated GIF (12.5 fps, infinite loop, 256 colours); every word, icon and line of the',
    'card is real HTML text at full resolution, so the signature stays crisp at any zoom level.',
    ''
  ].join('\r\n');
}

// Builds the full package zip. Returns { buffer, filename, slug, base, entries }.
export async function buildExportZip(cfg, { baseUrl, onProgress } = {}) {
  const t = cfg.text;
  const base = fileBase(t.name);
  const slug = slugify(t.name, 'signature');

  onProgress?.({ stage: 'icons', pct: 5 });
  const icons = await ensureIcons(cfg, baseUrl);

  const specBig = motionSpec(cfg, 'big');
  const specSmall = motionSpec(cfg, 'small');
  onProgress?.({ stage: 'panels', pct: 15 });
  await ensurePanel(specBig, { baseUrl });
  await ensurePanel(specSmall, { baseUrl });
  onProgress?.({ stage: 'static', pct: 55 });
  await ensureStatic(cfg, 'big', { baseUrl });
  await ensureStatic(cfg, 'small', { baseUrl });
  onProgress?.({ stage: 'package', pct: 80 });

  const kBig = panelKey(specBig);
  const kSmall = panelKey(specSmall);
  const [bigHd, bigLite, bigStill, smallHd, smallLite, smallStill] = await Promise.all([
    read(panelFile(kBig, 'big', 'hd')),
    read(panelFile(kBig, 'big', 'lite')),
    read(panelFile(kBig, 'big', 'still')),
    read(panelFile(kSmall, 'small', 'hd')),
    read(panelFile(kSmall, 'small', 'lite')),
    read(panelFile(kSmall, 'small', 'still'))
  ]);

  const iconBufs = {};
  for (const n of icons.names) iconBufs[n] = await read(path.join(icons.dir, n + '.png'));

  const stBig = await ensureStatic(cfg, 'big', { baseUrl });
  const stSmall = await ensureStatic(cfg, 'small', { baseUrl });
  const [staticBig, staticSmall] = await Promise.all([read(stBig.file), read(stSmall.file)]);

  // ---- HTML variants ----
  const localHtml = (size) => {
    const suffix = size === 'big' ? 'New' : 'Reply';
    const files = `${base}-${suffix}_files`;
    return renderSignature(cfg, {
      size,
      mode: 'export',
      panelSrc: `${files}/panel.gif`,
      asset: (n) => `${files}/${n}.png`,
      fontCss: FONT_CSS
    });
  };
  const newHtm = localHtml('big');
  const replyHtm = localHtml('small');
  const hosted = buildHostedTemplates(cfg, { baseUrl: '{{ASSET_BASE_URL}}', slug, fontCss: FONT_CSS });

  const zip = new JSZip();

  // ---- readme + installer + config ----
  zip.file('README.txt', readme(cfg, { base, slug, date: new Date().toISOString().slice(0, 10) }));
  zip.file(`Install-${base}-Signatures.bat`, batFile(base, t.name));
  zip.file('signature.json', JSON.stringify(cfg, null, 2));

  // ---- outlook (lite GIFs) ----
  const addOutlookPair = (prefix, gifBig, gifSmall) => {
    zip.file(`${prefix}${base}-New.htm`, newHtm);
    zip.file(`${prefix}${base}-Reply.htm`, replyHtm);
    for (const n of icons.names) zip.file(`${prefix}${base}-New_files/${n}.png`, iconBufs[n]);
    zip.file(`${prefix}${base}-New_files/panel.gif`, gifBig);
    for (const n of icons.names) zip.file(`${prefix}${base}-Reply_files/${n}.png`, iconBufs[n]);
    zip.file(`${prefix}${base}-Reply_files/panel.gif`, gifSmall);
  };
  addOutlookPair('outlook/', bigLite, smallLite);
  addOutlookPair('outlook/HD-optional/', bigHd, smallHd);

  // ---- hosted templates ----
  zip.file(`hosted/${slug}-newmail.htm`, hosted.newmail);
  zip.file(`hosted/${slug}-reply.htm`, hosted.reply);

  // ---- flat email assets ----
  const assetFiles = {
    [`${slug}-newmail-hd.gif`]: bigHd,
    [`${slug}-newmail.gif`]: bigLite,
    [`${slug}-newmail.png`]: bigStill,
    [`${slug}-reply-hd.gif`]: smallHd,
    [`${slug}-reply.gif`]: smallLite,
    [`${slug}-reply.png`]: smallStill
  };
  for (const n of icons.names) assetFiles[`${slug}-${n}.png`] = iconBufs[n];
  for (const [f, buf] of Object.entries(assetFiles)) zip.file(`email-assets/${f}`, buf);
  zip.file('hosted/asset-urls.txt', Object.keys(assetFiles).map((f) => `{{ASSET_BASE_URL}}/${f}`).join('\r\n') + '\r\n');

  // ---- static PNG stills ----
  zip.file(`static/${slug}-newmail.png`, staticBig);
  zip.file(`static/${slug}-reply.png`, staticSmall);

  onProgress?.({ stage: 'zip', pct: 90 });
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  onProgress?.({ stage: 'done', pct: 100 });
  return { buffer, filename: `SealCraft-${slug}-signature.zip`, slug, base, entries: Object.keys(zip.files).filter((f) => !zip.files[f].dir) };
}
