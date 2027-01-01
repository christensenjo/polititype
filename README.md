# Polititype

Polititype is an interactive map of American political vocabulary. Open **[polititype.xyz](https://polititype.xyz)** to try it.

[![The Polititype map, with ideologies and descriptor terms grouped by similar stances and colored by ideological family](docs/images/map.webp)](https://polititype.xyz/map)

## Features

- **[Map](https://polititype.xyz/map).** 73 ideologies and descriptor terms are scored on 27 stance axes and drawn in 2D or 3D using UMAP, t-SNE or classical MDS. You can add layers for US officeholders, US commentators and thinkers, US historical figures, international figures, policies, and Pew's 2026 electorate typology.
- **[Explore](https://polititype.xyz/explore).** Talk through political questions with an AI guide to see roughly where your views fall on the map, along with the closest ideologies, figures and electorate groups. You can also set your scores by hand or play through a scripted sample conversation without an API key.
- **[Compare](https://polititype.xyz/compare).** Put any two ideologies, figures, policies or electorate groups side by side to see which stances they share and where they differ.
- **[Glossary](https://polititype.xyz/glossary).** Look up definitions of the terms and entries on the map. The [Electorate](https://polititype.xyz/electorate) page covers Pew's voter groups, and [Method](https://polititype.xyz/method) explains how the map is built.
- **Sharing.** Share your Explore result as a link or download it as an image. Someone who opens your link can compare your result with their own.

[![A scripted sample conversation in Explore, with the sample visitor placed on the map](docs/images/explore.webp)](https://polititype.xyz/explore)

*A scripted sample conversation in Explore.*

[![Compare page showing where Barack Obama and the Neoliberal entry agree and differ](docs/images/compare.webp)](https://polititype.xyz/compare)

*Comparing Barack Obama with Neoliberal.*

## Privacy and AI

Polititype has no accounts and no database. By default, live chat in Explore requires your own Anthropic API key, and Anthropic bills your account for the conversation.

Your browser stores the key for the current tab, or on your device if you choose "Remember on this device". The Polititype server uses the key to send recent messages to Anthropic. It does not save the key or log conversations. Share links contain only rounded scores and an optional display name. See [Security and cost](docs/SECURITY.md) for details.

## Tech stack

- **Server.** Rust and [Laravel for Rust](https://laravel.com/rust), deployed on Laravel Cloud. The server loads and validates the dataset, which is stored as JSON in `data/`.
- **Frontend.** React, TypeScript and Inertia, built with Vite Plus. The map uses D3, and the browser calculates the map projections.

## Local development

You need Rust 1.99 or later and Node.js (`^22.18.0 || ^24.11.0 || >=26.0.0`). No database is required.

```bash
git clone https://github.com/christensenjo/polititype.git
cd polititype
npm ci
cp .env.example .env
cargo run -- key:generate
npm run dev
```

Open http://127.0.0.1:8000. See [Development](docs/DEVELOPMENT.md) for tests, configuration and a production build.

## Documentation

- [Development](docs/DEVELOPMENT.md): tests, Lighthouse, Explore internals, sharing and the code layout.
- [Deploying to Laravel Cloud](docs/DEPLOY.md): hosting and environment settings.
- [Security and cost](docs/SECURITY.md): key handling, rate limits and AI costs.
- [Design system](docs/system/README.md) and [brand assets](brand/README.md) cover the visual design.

## License

The code is licensed under the [MIT License](LICENSE). Third-party content is excluded from this license:

- Photos of people come from Wikimedia Commons and are public domain or licensed under CC0, CC BY or CC BY-SA. The app shows each photo's author, license and source on the [Method page](https://polititype.xyz/method); the same details are in [data/headshots.json](data/headshots.json).
- The Mona Sans and IBM Plex Mono fonts use the SIL Open Font License ([Mona Sans](public/fonts/MonaSans-OFL.txt), [IBM Plex Mono](public/fonts/IBMPlexMono-OFL.txt)).
- Data cited from third-party sources, such as Pew Research Center and Gallup, remains subject to those sources' terms.

---

Built by [Joel Christensen](https://joelchristensen.dev). If you like Polititype, consider [starring the repository](https://github.com/christensenjo/polititype).
