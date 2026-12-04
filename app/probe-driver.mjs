const port = 9333;
const mode = process.argv[2] ?? 'full';
const url = 'http://localhost:5274/probe.html';
const created = await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`, {
  method: 'PUT',
}).then((r) => r.json());
const ws = new WebSocket(created.webSocketDebuggerUrl);
await new Promise((resolve) => ws.addEventListener('open', resolve));
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const args = msg.params.args.map((a) => a.value ?? a.description).join(' ');
    if (msg.params.type === 'error' || msg.params.type === 'warning') {
      console.log(`[console.${msg.params.type}]`, args);
    }
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    console.log('[page exception]', JSON.stringify(msg.params.exceptionDetails).slice(0, 800));
  }
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
await send('Runtime.enable');
await send('Page.enable');
await new Promise((r) => setTimeout(r, 5000));
async function evalJs(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(
      result.exceptionDetails.text + ' ' + JSON.stringify(result.exceptionDetails.exception ?? {})
    );
  }
  return result.result.value;
}

const result = await evalJs(`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const caretInfo = () => {
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode) return { empty: true };
    const node = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
    const block = node.closest('.bn-block');
    const outer = node.closest('.bn-block-outer');
    const order = [...document.querySelectorAll('.bn-block-outer')].map((b) => b.getAttribute('data-id'));
    return {
      blockId: block?.getAttribute('data-id') ?? outer?.getAttribute('data-id'),
      index: block ? order.indexOf(block.getAttribute('data-id')) : -1,
      offset: sel.anchorOffset,
      focusOffset: sel.focusOffset,
      collapsed: sel.isCollapsed,
      text: block?.innerText,
    };
  };
  const content = document.querySelector('[contenteditable="true"]');
  const p = document.querySelector('.bn-block-outer[data-id="b1"] p');
  content.focus();
  const textNode = p.firstChild;
  const range = document.createRange();
  range.setStart(textNode, 6);
  range.setEnd(textNode, 10);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  const copyDt = new DataTransfer();
  const copyEv = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: copyDt });
  const copyHandled = content.dispatchEvent(copyEv);
  const copied = {
    copyHandled,
    types: [...copyDt.types],
    bn: copyDt.getData('blocknote/html'),
    html: copyDt.getData('text/html'),
    plain: copyDt.getData('text/plain'),
  };

  const caret = document.createRange();
  caret.selectNodeContents(p);
  caret.collapse(false);
  sel.removeAllRanges();
  sel.addRange(caret);
  content.focus();
  const before = caretInfo();

  const pasteDt = new DataTransfer();
  const mode = ${JSON.stringify(mode)};
  if (mode === 'html' || mode === 'full') pasteDt.setData('text/html', copied.html || '<p>beta</p>');
  if (mode === 'bn' || mode === 'full') pasteDt.setData('blocknote/html', copied.bn || '<p>beta</p>');
  if (mode === 'plain' || mode === 'full') pasteDt.setData('text/plain', copied.plain || 'beta');
  if (mode === 'markdown') pasteDt.setData('text/plain', '**beta**');
  const pasteEv = new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: pasteDt });
  const pasteHandled = content.dispatchEvent(pasteEv);
  const immediately = caretInfo();
  await sleep(50);
  const after50 = caretInfo();
  await sleep(500);
  const after = caretInfo();
  return {
    mode,
    copied,
    pasteHandled,
    before,
    immediately,
    after50,
    after,
    updates: window.__updates,
    blocks: window.__blocks.map((b) => ({ id: b.id, type: b.type, content: b.content })),
  };
})()`);
console.log(JSON.stringify(result, null, 2));
ws.close();
