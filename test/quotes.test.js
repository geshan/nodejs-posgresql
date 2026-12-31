const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../app');
const db = require('../services/db');
const quotesService = require('../services/quotes');

const SEED_QUOTES = [
  { id: 1, quote: 'There are only two kinds of languages: the ones people complain about and the ones nobody uses.', author: 'Bjarne Stroustrup' },
  { id: 2, quote: 'Any fool can write code that a computer can understand. Good programmers write code that humans can understand.', author: 'Martin Fowler' },
  { id: 3, quote: 'First, solve the problem. Then, write the code.', author: 'John Johnson' },
  { id: 4, quote: 'Java is to JavaScript what car is to Carpet.', author: 'Chris Heilmann' },
  { id: 5, quote: 'Always code as if the guy who ends up maintaining your code will be a violent psychopath who knows where you live.', author: 'John Woods' },
  { id: 6, quote: "I'm not a great programmer; I'm just a good programmer with great habits.", author: 'Kent Beck' },
  { id: 7, quote: 'Truth can only be found in one place: the code.', author: 'Robert C. Martin' },
  { id: 8, quote: 'If you have to spend effort looking at a fragment of code and figuring out what it\'s doing, then you should extract it into a function and name the function after the "what".', author: 'Martin Fowler' },
  { id: 9, quote: 'The real problem is that programmers have spent far too much time worrying about efficiency in the wrong places and at the wrong times; premature optimization is the root of all evil (or at least most of it) in programming.', author: 'Donald Knuth' },
  { id: 10, quote: 'SQL, Lisp, and Haskell are the only programming languages that I’ve seen where one spends more time thinking than typing.', author: 'Philip Greenspun' },
  { id: 11, quote: 'Deleted code is debugged code.', author: 'Jeff Sickel' },
];

/**
 * Converts a PostgreSQL ILIKE pattern (using '\' as default escape char) into a RegExp.
 */
function ilikePatternToRegExp(pattern) {
  let regexStr = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '\\' && i + 1 < pattern.length) {
      i += 1;
      regexStr += pattern[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (ch === '%') {
      regexStr += '.*';
    } else if (ch === '_') {
      regexStr += '.';
    } else {
      regexStr += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
  }
  regexStr += '$';
  return new RegExp(regexStr, 'i');
}

/**
 * Simulates PostgreSQL execution for SELECT ... FROM quote [WHERE author ILIKE $1] LIMIT $X OFFSET $Y.
 */
function executeMockQuoteQuery(sql, params) {
  let rows = [...SEED_QUOTES];
  let limit;
  let offset;

  if (sql.includes('WHERE author ILIKE $1')) {
    const regex = ilikePatternToRegExp(params[0]);
    rows = rows.filter((row) => regex.test(row.author));
    limit = Number(params[1]);
    offset = Number(params[2]);
  } else {
    limit = Number(params[0]);
    offset = Number(params[1]);
  }

  return rows.slice(offset, offset + limit);
}

test.describe('quotesService.getMultiple unit tests', () => {
  test('uses base query without WHERE clause when author is omitted', async (t) => {
    const mockFn = t.mock.method(db, 'query', async () => SEED_QUOTES.slice(0, 10));

    const result = await quotesService.getMultiple();

    assert.equal(mockFn.mock.callCount(), 1);
    const [sql, params] = mockFn.mock.calls[0].arguments;
    assert.equal(sql, 'SELECT id, quote, author FROM quote LIMIT $1 OFFSET $2');
    assert.deepEqual(params, [10, 0]);
    assert.equal(result.data.length, 10);
    assert.deepEqual(result.meta, { page: 1 });
  });

  test('uses parameterized WHERE author ILIKE $1 when author is provided', async (t) => {
    const expected = SEED_QUOTES.filter((q) => q.author.toLowerCase().includes('martin'));
    const mockFn = t.mock.method(db, 'query', async () => expected);

    const result = await quotesService.getMultiple(1, 'martin');

    assert.equal(mockFn.mock.callCount(), 1);
    const [sql, params] = mockFn.mock.calls[0].arguments;
    assert.equal(sql, 'SELECT id, quote, author FROM quote WHERE author ILIKE $1 LIMIT $2 OFFSET $3');
    assert.deepEqual(params, ['%martin%', 10, 0]);
    assert.deepEqual(result, { data: expected, meta: { page: 1 } });
  });

  test('trims whitespace around author and adapts offset for page > 1', async (t) => {
    const mockFn = t.mock.method(db, 'query', async () => []);

    const result = await quotesService.getMultiple(2, '  fowler  ');

    const [sql, params] = mockFn.mock.calls[0].arguments;
    assert.equal(sql, 'SELECT id, quote, author FROM quote WHERE author ILIKE $1 LIMIT $2 OFFSET $3');
    assert.deepEqual(params, ['%fowler%', 10, 10]);
    assert.deepEqual(result, { data: [], meta: { page: 2 } });
  });

  test('ignores whitespace-only or empty author and defaults to unfiltered query', async (t) => {
    const mockFn = t.mock.method(db, 'query', async () => SEED_QUOTES.slice(0, 10));

    await quotesService.getMultiple(1, '   ');
    await quotesService.getMultiple(1, '');

    assert.equal(mockFn.mock.callCount(), 2);
    for (const call of mockFn.mock.calls) {
      const [sql, params] = call.arguments;
      assert.equal(sql, 'SELECT id, quote, author FROM quote LIMIT $1 OFFSET $2');
      assert.deepEqual(params, [10, 0]);
    }
  });

  test('escapes LIKE wildcard characters (%, _, \\) safely within parameterized input', async (t) => {
    const mockFn = t.mock.method(db, 'query', async () => []);

    await quotesService.getMultiple(1, '100%_test\\');

    const [sql, params] = mockFn.mock.calls[0].arguments;
    assert.equal(sql, 'SELECT id, quote, author FROM quote WHERE author ILIKE $1 LIMIT $2 OFFSET $3');
    assert.deepEqual(params, ['%100\\%\\_test\\\\%', 10, 0]);
  });

  test('safely parameterizes potential SQL injection payloads', async (t) => {
    const mockFn = t.mock.method(db, 'query', async () => []);
    const payload = "' OR '1'='1";

    await quotesService.getMultiple(1, payload);

    const [sql, params] = mockFn.mock.calls[0].arguments;
    assert.equal(sql, 'SELECT id, quote, author FROM quote WHERE author ILIKE $1 LIMIT $2 OFFSET $3');
    assert.deepEqual(params, [`%${payload}%`, 10, 0]);
  });
});

test.describe('GET /quotes integration tests', () => {
  let server;
  let baseUrl;

  test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  test.after(async () => {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  test('GET /quotes without author returns paginated quotes', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.data.length, 10);
    assert.deepEqual(body.meta, { page: 1 });
  });

  test('GET /quotes?author=martin returns matching elements with 200 OK', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?author=martin`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.data.length, 3);
    assert.deepEqual(
      body.data.map((q) => q.author),
      ['Martin Fowler', 'Robert C. Martin', 'Martin Fowler']
    );
    assert.deepEqual(body.meta, { page: 1 });
  });

  test('GET /quotes?author=MARTIN performs case-insensitive search', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?author=MARTIN`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.data.length, 3);
    assert.ok(body.data.some((q) => q.author === 'Martin Fowler'));
    assert.ok(body.data.some((q) => q.author === 'Robert C. Martin'));
  });

  test('GET /quotes?author=fowler matches partial last name', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?author=fowler`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.data.length, 2);
    assert.ok(body.data.every((q) => q.author === 'Martin Fowler'));
  });

  test('GET /quotes?author=nonexistent returns an empty list with 200 OK', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?author=nonexistent`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.deepEqual(body, { data: [], meta: { page: 1 } });
  });

  test('GET /quotes?author=%20%20%20 treats whitespace-only author as no filter', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?author=%20%20%20`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.equal(body.data.length, 10);
  });

  test('GET /quotes with % or _ special characters does not act as wildcard', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const resPercent = await fetch(`${baseUrl}/quotes?author=${encodeURIComponent('%')}`);
    assert.equal(resPercent.status, 200);
    assert.deepEqual(await resPercent.json(), { data: [], meta: { page: 1 } });

    const resUnderscore = await fetch(`${baseUrl}/quotes?author=${encodeURIComponent('_')}`);
    assert.equal(resUnderscore.status, 200);
    assert.deepEqual(await resUnderscore.json(), { data: [], meta: { page: 1 } });
  });

  test('GET /quotes?page=2&author=martin passes page and author together', async (t) => {
    t.mock.method(db, 'query', async (sql, params) => executeMockQuoteQuery(sql, params));

    const res = await fetch(`${baseUrl}/quotes?page=2&author=martin`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.deepEqual(body, { data: [], meta: { page: '2' } });
  });

  test('GET /quotes returns 500 when database query fails', async (t) => {
    t.mock.method(db, 'query', async () => {
      throw new Error('DB connection failed');
    });

    const res = await fetch(`${baseUrl}/quotes?author=martin`);
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { message: 'DB connection failed' });
  });
});
