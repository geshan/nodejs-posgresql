# nodejs-posgresql

A demo Quotes REST API using Node.js and PostgreSQL. Built with Express Js for this [Node.js PostgreSQL tutorial](https://geshan.com.np/blog/2021/01/nodejs-postgresql-tutorial/).

## Deploy with Heroku

[![Deploy](https://www.herokucdn.com/deploy/button.svg)](https://heroku.com/deploy?template=https://github.com/geshan/nodejs-posgresql/tree/master)

## Deploy with Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/git/external?repository-url=https%3A%2F%2Fgithub.com%2Fgeshan%2Fnodejs-posgresql)

## Deploy to [Cyclic](https://app.cyclic.sh/#/join/geshan)

[![Deploy to Cyclic](https://deploy.cyclic.app/button.svg)](https://deploy.cyclic.app/)

## Deploy to [Render](https://render.com?utm_source=geshan.com.np)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy)

### Running on Vercel

At: [https://nodejs-postgresql.vercel.app/quotes](https://nodejs-postgresql.vercel.app/quotes)

## API Endpoints

### `GET /quotes`

Returns a paginated list of quotes.

- **Query Parameters:**
  - `page` (optional, default: `1`): Page number for pagination.
  - `author` (optional): Filter quotes by author using a case-insensitive partial match (e.g. `/quotes?author=martin` or `/quotes?page=1&author=fowler`). Empty or whitespace-only values are ignored.

- **Example Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": 2,
      "quote": "Any fool can write code that a computer can understand. Good programmers write code that humans can understand.",
      "author": "Martin Fowler"
    }
  ],
  "meta": {
    "page": 1
  }
}
```

## Running Tests

```bash
npm test
```

