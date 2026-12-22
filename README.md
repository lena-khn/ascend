# ASCEND

Self-improvement app that turns habits and discipline into progress you can see: ranks, levels, challenges and a personal plan.

![ASCEND store screens](store/play-screens/overview.png)

## What's in it

- **Progress**: habits, stats, ranks, achievements, challenges and boss events
- **Personal plan**: create, edit, pause and resume a development plan
- **Community**: groups, friends, a feed and private chats
- **Privacy**: direct and group chats are end-to-end encrypted. The design, and what it does not cover, is described in [SECURITY.md](SECURITY.md). It has not been independently audited

## Built with

Expo, React Native and TypeScript with Expo Router, backed by Supabase (Postgres with row-level security).

## Run it

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and fill in your own Supabase project values
3. Start Expo: `npm start`

Run the tests with `npm test`.

The landing page lives in [ascend-website](https://github.com/lianazenin-sudo/ascend-website).
