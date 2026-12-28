// How to connect Müdbard in each AI app, from the apps' own help pages in December 2026. They all take the same address.
const allow = 'When Müdbard’s page opens, sign in and click Allow.';
const link = (text, url) => ({text, url});
// A step is text, or a list of text and links. `needs` says who can use it, before anyone tries.
const APPS = [
  {name: 'Claude', needs: 'Works on every plan. The free plan allows one custom connector.', guide: 'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp',
    steps: [['Open ', link('Connectors', 'https://claude.ai/customize/connectors'), ', click Add, then Add custom connector.'], 'Paste the address and continue. Leave the sign-in method on OAuth and click Add.', allow, 'In a chat, click the plus button, then Connectors, and turn Müdbard on.']},
  {name: 'ChatGPT', needs: 'On the web only. Business, Enterprise and Edu can add to your boards. Pro can only look at them. OpenAI doesn’t list Free, Go or Plus for this.', guide: 'https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt',
    steps: [['Open ', link('Plugins', 'https://chatgpt.com/plugins'), ', click the plus button, then Add custom MCP server.'], 'Name it Müdbard, paste the address, and choose OAuth.', 'Accept the warning, click Create as a plugin, then install it.', allow, 'In a new chat, type @ and pick Müdbard.']},
  {name: 'Gemini', needs: 'Google offers this in the US, in English, to people 18 and over with a personal Google Account. Gemini’s History has to be on.', guide: 'https://support.google.com/gemini/answer/17209137',
    steps: [['On a computer, open ', link('Gemini', 'https://gemini.google.com'), ', then Settings, then Connected Apps. It may be under Personal Intelligence.'], 'Under Custom apps, click Add a custom app.', 'Paste the address and click Next. You don’t need the advanced fields.', allow, 'In a chat, type @ and pick Müdbard.']},
  {name: 'Grok', needs: 'Connectors are open to everyone on Grok. On a Business or Enterprise team, an admin has to add it first.', guide: 'https://docs.grok.com/grok/connectors',
    steps: [['Open ', link('Connectors', 'https://grok.com/connectors'), ', click New Connector, then Custom.'], 'Paste the address and connect. If it asks for a client ID or secret, leave those empty.', allow, 'In a new chat, ask Grok to use Müdbard.']},
  {name: 'Mistral', needs: 'Works on every plan in Mistral’s chat app, which used to be called Le Chat. On a team, an admin has to add it.', guide: 'https://docs.mistral.ai/le-chat/knowledge-integrations/connectors/mcp-connectors',
    steps: [['Open ', link('Mistral', 'https://chat.mistral.ai'), ', then Connectors, and click Add Connector.'], 'Choose Custom MCP Connector.', 'Name it Mudbard, without the dots, since names can’t have special characters. Paste the address and click Connect.', allow, 'In a new chat, ask Mistral to use Müdbard.']},
  {name: 'DeepSeek', needs: 'DeepSeek’s own app and website can’t connect to outside tools like Müdbard yet. You can still use a DeepSeek model in another app that takes custom MCP servers, such as Cursor, with your own DeepSeek key. Add the address there.', steps: []},
  {name: 'Other', needs: 'Any app that takes remote MCP servers with OAuth sign-in should work.',
    steps: ['In the app’s settings, look for connectors, plugins or MCP servers.', 'Add a custom one, paste the address, and choose OAuth. Leave any client ID or secret empty.', allow]},
];

const el = (tag, text = '') => { const e = document.createElement(tag); e.textContent = text; return e; };
const a = ({text, url}) => { const e = el('a', text); e.href = url; e.target = '_blank'; e.rel = 'noopener'; return e; };

/** Fills the picker and the steps under it, and remembers the app someone picked. */
export function connectSteps(picker, steps) {
  const show = name => {
    const app = APPS.find(x => x.name === name) || APPS[0], list = el('ol');
    for (const b of picker.children) b.setAttribute('aria-pressed', b.value === app.name);
    list.append(...app.steps.map(s => { const li = el('li'); li.append(...[s].flat().map(p => typeof p === 'string' ? p : a(p))); return li; }));
    steps.replaceChildren(el('p', app.needs), ...(app.steps.length ? [list] : []));
    if (app.guide) { const p = el('p', 'Menus change often. If yours looks different, see '); p.className = 'quiet'; p.append(a({text: `${app.name}’s own guide`, url: app.guide}), '.'); steps.append(p); }
  };
  picker.replaceChildren(...APPS.map(({name}) => { const b = el('button', name); b.type = 'button'; b.value = name; b.onclick = () => { show(name); try { localStorage.setItem('mudbard-app', name); } catch {} }; return b; }));
  let last; try { last = localStorage.getItem('mudbard-app'); } catch {}
  show(last);
}
