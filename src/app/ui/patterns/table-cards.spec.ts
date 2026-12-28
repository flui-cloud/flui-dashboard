import { layAsCards, layAsTable } from './table-cards';

function table(html: string): HTMLTableElement {
  const host = document.createElement('div');
  host.innerHTML = `<table>${html}</table>`;
  return host.querySelector('table')!;
}

const HEAD = `<thead><tr><th>Cluster</th><th>Status</th><th>Region</th><th>Version</th><th>Address</th>
  <th class="is-fit"><span class="fl-sr">Actions</span></th></tr></thead>`;

const parts = (t: HTMLTableElement, row = 0): string[] =>
  [...t.tBodies[0].rows[row].cells].map((c) => `${c.dataset['part']}:${c.dataset['name']}`);

describe('a table on a phone', () => {
  it('names every value after its column and leaves out the ones that are not there', () => {
    const t = table(`${HEAD}<tbody><tr>
      <td><a>main</a></td><td><fl-status><span>Active</span></fl-status></td><td>fsn1</td><td>—</td>
      <td>a.very.long.address.example.com</td><td class="is-fit"><button>…</button></td></tr></tbody>`);
    layAsCards(t);
    expect(t.dataset['cards']).toBe('');
    expect(parts(t)).toEqual([
      'title:Cluster',
      'status:Status',
      'fact:Region',
      'none:Version',
      'long:Address',
      'actions:Actions',
    ]);
  });

  it('takes the first real cell as the title when a row starts with a choice', () => {
    const t = table(
      `<thead><tr><th class="is-fit"><span class="fl-sr">Select</span></th><th>Name</th><th>Size</th><th>Price</th></tr></thead>
       <tbody><tr><td class="is-fit"><input type="radio" /></td><td>small</td><td>4 GB</td><td>€4</td></tr></tbody>`,
    );
    layAsCards(t);
    expect(parts(t)).toEqual(['lead:Select', 'title:Name', 'fact:Size', 'fact:Price']);
  });

  it('gives a row that spans the columns the whole card, and keeps the names in step after it', () => {
    const t = table(`${HEAD}<tbody><tr><td colspan="6">Nothing here</td></tr>
      <tr><td colspan="2">main</td><td>fsn1</td></tr></tbody>`);
    layAsCards(t);
    expect(parts(t)).toEqual(['whole:']);
    expect(parts(t, 1)[1]).toBe('title:Region');
  });

  it('names every status after the first, so two of them are never mistaken', () => {
    const status = (label: string) => `<td><fl-status><span>${label}</span></fl-status></td>`;
    const t = table(
      `<thead><tr><th>Domain</th><th>Sending</th><th>SPF</th><th>DKIM</th></tr></thead>
       <tbody><tr><td>example.com</td>${status('On')}${status('Valid')}${status('Missing')}</tr></tbody>`,
    );
    layAsCards(t);
    expect(parts(t)).toEqual(['title:Domain', 'status:Sending', 'fact:SPF', 'fact:DKIM']);
  });

  it('keeps the names in step under a cell that spans several rows', () => {
    const t = table(
      `<thead><tr><th>Cluster</th><th>Node</th><th>Address</th></tr></thead>
       <tbody><tr><td rowspan="2">main</td><td>node-1</td><td>10.0.0.1</td></tr>
       <tr><td>node-2</td><td>10.0.0.2</td></tr><tr><td>eu</td><td>node-3</td><td>10.0.0.3</td></tr></tbody>`,
    );
    layAsCards(t);
    expect(parts(t, 1)).toEqual(['title:Node', 'fact:Address']);
    expect(parts(t, 2)).toEqual(['title:Cluster', 'fact:Node', 'fact:Address']);
  });

  it('keeps a symbol under a heading that is only read aloud, and a dash that is explained', () => {
    const t = table(
      `<thead><tr><th>Run</th><th>Size</th><th class="is-fit"><span class="fl-sr">Encryption</span></th><th>Stored</th></tr></thead>
       <tbody><tr><td>Today</td><td>2 GB</td><td class="is-fit"><span role="img" aria-label="Encrypted"></span></td>
       <td><span aria-label="Nothing stored">—</span></td></tr></tbody>`,
    );
    layAsCards(t);
    expect(parts(t).slice(2)).toEqual(['fact:Encryption', 'fact:Stored']);
  });

  it('is still a table to a screen reader, and leaves no trace on the full dashboard', () => {
    const t = table(`${HEAD}<tbody><tr><td role="rowheader">main</td><td>x</td></tr></tbody>`);
    layAsCards(t);
    const [name, value] = [...t.tBodies[0].rows[0].cells];
    expect([t, t.tBodies[0].rows[0], name, value].map((el) => el.getAttribute('role'))).toEqual([
      'table',
      'row',
      'rowheader',
      'cell',
    ]);
    layAsTable(t);
    expect([t, name, value].map((el) => el.getAttribute('role'))).toEqual([
      null,
      'rowheader',
      null,
    ]);
  });

  it('gives the whole width to what is written in, also with two columns', () => {
    const t = table(`<thead><tr><th>Application</th><th>Name</th>
      <th class="is-fit"><span class="fl-sr">Actions</span></th></tr></thead>
      <tbody><tr><td>shop</td><td><input /></td><td class="is-fit"><button>Take out</button></td></tr></tbody>`);
    layAsCards(t);
    expect(parts(t)).toEqual(['title:Application', 'long:Name', 'actions:Actions']);
  });

  it('keeps a table of two columns, and one it is asked to give back', () => {
    const two = table('<thead><tr><th>Name</th><th>Value</th></tr></thead><tbody></tbody>');
    layAsCards(two);
    expect(two.dataset['cards']).toBeUndefined();
    const back = table(`${HEAD}<tbody></tbody>`);
    layAsCards(back);
    layAsTable(back);
    expect(back.dataset['cards']).toBeUndefined();
  });
});
