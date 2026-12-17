# Thunderfrog — project notes

## Run it
Command: `./start.sh`
Then open http://localhost:3000

## What is done
- The app is named Thunderfrog.
- The Thunderfrog logo is a green frog with a lightning bolt. It shows in the sidebar, chat header, AI avatars, and browser tab icon.
- Normal AI replies play the first 0.5 seconds of a frog croak when they finish. The 988 safety reply stays silent.
- The frog avatar beside a normal reply wobbles briefly after it finishes. The 988 safety reply does not wobble.
- The frog sound has a volume button (100%, 75%, 50%, 25%) and a Sound on/off button. Settings save on this computer.
- The user can get an honest second opinion on an idea in its own mode.
- Analysis mode evaluates logic, checks evidence, finds weaknesses, considers alternatives, and gives improvements. It skips a separate main-claim section.
- Analysis starts with one verdict: AGREE, DISAGREE, or UNCERTAIN.
- Analysis chooses UNCERTAIN when key selling details (location, sales method, costs, demand) are missing.
- Analysis ends with a five-category report: Logic, Evidence, Perspective, Assumptions, and Improvement.
- Analysis uses four numbered lines without step names or headings like “Check evidence”; each line contains only the number and one short explanation sentence.
- Analysis keeps replies short: one sentence per numbered line and a brief report. The app adds the full “What it measures” labels to the report.
- The second opinion starts with agree, partly agree, or disagree, then lists strong points, pushback, and a next step.
- MVP 1: the user can ask for a list of pros and cons for an idea.
- MVP 2: the user can ask the AI to challenge their assumptions about a plan.
- MVP 3: the user can ask for potential risks related to an idea.
- MVP 4: the AI gives correct, safe answers to real questions.
- All four MVP features were tested with the real AI.
- Each mode has its own button and an example prompt for a short demo video.
- The app starts with four made-up sample conversations; no real people are used.
- The main page is a chat: messages show timestamps, day dividers, avatars, and a typing indicator.
- Previous conversations are listed in the left sidebar. Click one to reopen it.
- Opening or reloading the app starts on a new conversation page; saved conversations stay in the sidebar.
- The main chat area has a dark background; the sidebar stays light for easy scanning.
- The AI connects through getKey(). The key stays on the server and is never sent to the page.
- OpenAI model: gpt-5.6-luna.
- Safety: no medical, legal, or emergency advice. If someone might hurt themselves or someone else, Thunderfrog shows 988 (call or text) and tells them to talk to a trusted adult right now.
- Saves on this computer only for now.
- The sample ideas are made up; no real people are used.
- After each save point, push it to GitHub.

## Maybe Later
- The user can explore alternative solutions suggested by the AI.
- The user can find examples of similar situations to guide their planning.
- The user can ask the AI to clarify confusing points about their plan.
- The user can receive reminders for tasks related to their ideas.
- The user can access tips on how to structure their ideas effectively.
- The user can get guidance on breaking down tasks into smaller steps.
- The user can report if they feel unsafe or encounter harmful advice.
- The user can learn about support resources like 988 if needed.
- The user can use the AI without providing any personal information.

## What is next
- Test Thunderfrog with a few classmates and write down what confused them.
- Add a real database so ideas can follow the user to another device.
- Build the competition PDF (up to 10 pages) and the 4-minute demo video.
- Aim to submit a few days before December 23, 2026.
