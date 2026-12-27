# Laffa لفّة

The whole world on one record: famous songs in full, live radio from more than 200 countries, and independent artists.

This branch holds the website, the accounts, the admin page and the song lists. It runs on Cloudflare's free plan.

| Folder | What is in it |
| --- | --- |
| `site/` | The app and the admin page, as people see them |
| `site/c1/` | The song lists, made from open data |
| `server/` | Accounts, plans, payments with Fawry, Paymob, Vodafone Cash and InstaPay, ads, help and backups |

## Where it is

Laffa is online at **[music.laffa.workers.dev](https://music.laffa.workers.dev/)**, and its admin page is the same address with `/admin` at the end.

Every change to this branch goes online by itself, two or three minutes later.

## Put it on another Cloudflare account

1. In the Cloudflare dashboard open **Workers & Pages**, press **Create application** and make an empty Hello World project with the name in `wrangler.jsonc`.
2. Open the project's **Settings**, then **Builds**, and connect this repository with the branch `main`. The import page can't be used, because it only takes the repository's first branch, which holds the old website.
3. Open the address with `/admin` at the end and make the owner's account. The first person to do this is the owner.

## Nothing secret lives here

Payment keys, wallet numbers and customer data are typed into the admin page and kept in the database, never in this repository.

## Where the music comes from

- Famous songs play in YouTube's own player, from the channels that put them there.
- Song names and singers come from [MusicBrainz](https://musicbrainz.org), and how often songs are played from [ListenBrainz](https://listenbrainz.org). Laffa only holds sums, never anyone's listening.
- Independent artists come from [Audius](https://audius.co), under the terms each artist chose.
- Radio stations come from the [Radio Browser](https://www.radio-browser.info) community.
- The letters are [Lalezar](https://github.com/BornaIz/Lalezar) and [Readex Pro](https://github.com/ThomasJockin/readexpro), both under the SIL Open Font License.
