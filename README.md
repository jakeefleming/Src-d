# Src'd

![TeamPhoto](https://github.com/user-attachments/assets/ac2a091a-f2b9-4e88-8b07-b31d92c582f2)

By using AI to power company discovery and personalized outreach, Src’d automates the currently tedious and repetitive early stages of deal sourcing for LMM PE firms. Anticipated functionalities include:
* Taking a client's background (ie, fund size, industry, etc) and ranking potential new targets for sourcing
* Scraping conference lists (and eventually the web) to identify new targets the client hasn't heard of yet
* Searching through employees at target companies and selecting the best candidates for outreach based on position, tenure, and mutual connections
* Gathering contact information on identified candidates and automatically sending a personalized outreach based on user preferences
* Providing a unified source for clients to track the stages of outreach across all target companies
* Collecting data/analytics based on outreach success and continually improving product algorithms and AI models


## Architecture

Monorepo with separate frontend and backend apps.

- Frontend: React + Vite, JavaScript, Tailwind CSS, Zustand for client state
  - Routes: Dashboard, Uploads, Upload, Investor Profile
  - Mocked uploads (localStorage) for CSV flow (to be moved to API later)
  - Investor Profile uses backend via `/api/users`

- Backend: Node.js + Express + MongoDB (Mongoose)
  - Routes: `/api/health`, `/api/users`
  - Models/Controllers: `User` (matches Investor Profile fields)
  - CORS + morgan logging; `.env` for config

## Setup
Currently, do the following steps in the terminal to run the code:
* Clone the repository
* cd into the backend folder
* run 'npm install'
* run 'node src/server.js'
* cd into the frontend folder
* run 'npm install'
* run 'npm run dev'
* CMD click on the link that pops up

## Deployment

TBD. High level:
- Backend: deploy Node/Express to a host (Railway/Render/Fly/Heroku/etc) with `MONGODB_URI` (Atlas) and `CORS_ORIGIN` set.
- Frontend: build `frontend` with `npm run build` and host static files (Vercel/Netlify/etc) with `VITE_API_URL` pointing to the deployed API.


## Authors
* Samuel Alkire
* Ansh Motiani
* Jake Fleming
* Caleb Ash
* Oskar Magnusson

## Acknowledgments
All files in this repository were written with help from Cursor and ChatGPT. We have taken the time to understand the code and tech stack in our process of researching and testing the application.
