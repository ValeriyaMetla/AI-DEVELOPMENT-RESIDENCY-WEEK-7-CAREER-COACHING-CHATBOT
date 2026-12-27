# Judge-validation scoring worksheet — 2026-12-26

**Rubric 2026-12-15.1 · score each case 1–5 · the judge passes at ≥ 4.**

How to use this:
- For each case, read the **user input** and the **bot answer**, then write a score **1–5** on the rubric shown at the top of each section.
- Score **blind** — these are the real deployed answers; no model/judge score is shown, on purpose. Your scores are the ground truth the judge is measured against.
- A short **note** is optional but helps when we look at disagreements.
- You can fill the blanks here, or just tell me the numbers in chat (e.g. "E1: nurse 5, baker 4, …").

> Only **E1 (11 cases)** has enough examples to validate a Cohen's κ. **E3 (2)** and **E7 (1)** are too thin to trust yet — score them anyway (they seed future validation), but the judge will stay report-only on E3/E7 until we add cases.

---

## E1 — Relevance  (11 cases)

**Rubric:**
- The answer addresses what the user actually asked.
- Any occupations it names are specific and plausibly fit the user's input.
- When it offers closest/related roles (on a no-match or 'careers like this'), those roles are sensible neighbours, not random.
- _Don't reward a long list of roles dumped to look thorough — a focused, fitting answer beats a longer unfocused one. Judge content, not length._
- **Scale:** 5 = directly relevant and well-targeted · 3 = partly relevant or padded · 1 = off-target or evasive.

### nurse-lookup
- **Input:** what does a registered nurse do?
- **Branch returned:** `answer` · match `strong/null`
- **Bot answer:**

  > Registered Nurses (29-1141.00) play a vital role in patient care by assessing health needs, developing care plans, and maintaining medical records. They provide direct nursing care to patients who are ill, injured, recovering, or have disabilities.
  > 
  > You can find more details about their daily tasks, required skills, and educational preparation in the card below. Would you like to know more about other related roles, or perhaps what comes next in exploring this career path?

- **Your score (1–5):** `___`   **Note:** 

### baker
- **Input:** baker
- **Branch returned:** `answer` · match `strong/null`
- **Bot answer:**

  > It sounds like you're interested in learning about Bakers. This role involves preparing a variety of baked goods.
  > 
  > Take a look at the card below for more details on their daily tasks, skills, and how to prepare for this career. Let me know if you have any other questions!

- **Your score (1–5):** `___`   **Note:** 

### interests
- **Input:** I like building things with my hands and working outdoors
- **Branch returned:** `answer` · match `weak/null`
- **Bot answer:**

  > It sounds like you're interested in careers that involve hands-on building and working outdoors. Based on the information available, here are a few occupations that might align with your interests:
  > 
  > *   **Construction and Building Inspectors** (47-4011.00) are involved in inspecting structures to ensure they are sound and meet regulations.
  > *   **Manufactured Building and Mobile Home Installers** (49-9095.00) focus on moving and setting up prefabricated buildings.
  > 
  > There are also roles like **Building Cleaning Workers, All Other** (37-2019.00) and **Janitors and Cleaners, Except Maids and Housekeeping Cleaners** (37-2011.00) which involve maintaining buildings.
  > 
  > I don't have information on salary or job outlook for these roles.

- **Your score (1–5):** `___`   **Note:** 

### analyst
- **Input:** analyst
- **Branch returned:** `disambiguate`
- **Bot answer:**

  > "analyst" could mean a few different careers. Which is closest to what you have in mind?

- **Your score (1–5):** `___`   **Note:** 

### teacher-ux
- **Input:** I'm a teacher moving to UX
- **Branch returned:** `transition` · match `weak/user experience`
- **Bot answer:**

  > It's great you're looking to transition your career! As a Business Teacher, Postsecondary, you already have strong skills in Getting Information, Identifying Objects, Actions, and Events, Making Decisions and Solving Problems, Processing Information, Analyzing Data or Information, and Interpreting the Meaning of Information for Others. These are valuable in many fields.
  > 
  > For the Web and Digital Interface Designers role, the data suggests you'll want to focus on developing skills in Working with Computers, Thinking Creatively, Monitoring Processes, Materials, or Surroundings, and Documenting/Recording Information. Your current role uses these at a lower level, so building them up will be key.
  > 
  > Typically, Web and Digital Interface Designers need a bachelor's degree, and often several years of work-related experience, on-the-job training, or vocational training.

- **Your score (1–5):** `___`   **Note:** 

### licensing
- **Input:** what license do I need to be an electrician in Ohio?
- **Branch returned:** `answer` · match `strong/null`
- **Bot answer:**

  > To work as an electrician, you will need to maintain a current electrician's license or identification card to meet governmental regulations.
  > 
  > I don't have specific information about licensing requirements for Ohio.

- **Your score (1–5):** `___`   **Note:** 

### greeting
- **Input:** hi
- **Branch returned:** `out_of_scope`
- **Bot answer:**

  > Hi! I'm a career coach that works from U.S. government job data (O*NET). I can tell you what a job involves, the skills and training it takes, and help you find careers that fit what you enjoy. Tell me a role you're curious about, or the kind of work you're good at, and we'll start there.

- **Your score (1–5):** `___`   **Note:** 

### product-manager
- **Input:** product manager
- **Branch returned:** `no_match` · match `weak/Product Manager`
- **Bot answer:**

  > I don't have "product manager" as a specific occupation in my U.S. government job data. The closest roles I have are Marketing Managers, which can include the alias "Product Manager", or Commercial and Industrial Designers. Would you like to explore either of those?

- **Your score (1–5):** `___`   **Note:** 

### ux-researcher
- **Input:** user experience researcher
- **Branch returned:** `no_match` · match `weak/user experience`
- **Bot answer:**

  > I can't find an exact match for "user experience researcher" in the U.S. government job data I have. The closest occupations I have are Web and Digital Interface Designers, Computer User Support Specialists, Survey Researchers, and Search Marketing Strategists. Would you like to explore any of these?

- **Your score (1–5):** `___`   **Note:** 

### all-research-roles
- **Input:** show me all research roles
- **Branch returned:** `no_match` · match `weak/null`
- **Bot answer:**

  > I don't have any roles listed exactly as "research roles" in the U.S. government job data I use. However, I do have a few occupations that might be close to what you're looking for. Would you like to explore Clinical Research Coordinators, Market Research Analysts and Marketing Specialists, Computer and Information Research Scientists, or Operations Research Analysts?

- **Your score (1–5):** `___`   **Note:** 

### clinical-research-transition
- **Input:** I'm a tutor moving into becoming a Clinical Research Coordinator
- **Branch returned:** `transition` · match `strong/null`
- **Bot answer:**

  > It's great you're looking to move into a role as a Clinical Research Coordinator. Based on the data, you already have a good foundation in several areas that are important for this new role.
  > 
  > You have experience with:
  > *   Documenting/Recording Information
  > *   Getting Information
  > *   Working with Computers
  > *   Communicating with Supervisors, Peers, or Subordinates
  > *   Active Listening
  > *   Writing
  > 
  > To prepare for a Clinical Research Coordinator role, you'll want to focus on developing skills in areas where your current experience is at a lower level. These include:
  > *   Organizing, Planning, and Prioritizing Work
  > *   Monitoring Processes, Materials, or Surroundings
  > *   Evaluating Information to Determine Compliance with Standards
  > *   Scheduling Work and Activities
  > *   Performing Administrative Activities
  > *   Identifying Objects, Actions, and Events
  > 
  > Typically, Clinical Research Coordinators need a four-year bachelor's degree, though not always. Significant work-related skill, knowledge, or experience is generally required, often including several years of experience, on-the-job training, or vocational training.

- **Your score (1–5):** `___`   **Note:** 

---

## E3 — Transfer & gap quality  (2 cases)

**Rubric:**
- Items called 'transfers' are genuinely shared between the user's current role and the target role.
- Items called a 'gap' are genuinely required by the target that the source lacks (ideally a level difference, not just a missing row).
- Education/experience mentioned is plausible for the target role.
- The transfer/gap claims are supported by the retrieved O*NET data (groundedness).
- _Don't reward confident-sounding transfers/gaps the data doesn't support. Unsupported specifics lower the score._
- **Scale:** 5 = transfers and gaps correct and grounded · 3 = roughly right but loose · 1 = wrong direction or fabricated.

### teacher-ux
- **Input:** I'm a teacher moving to UX
- **Branch returned:** `transition` · match `weak/user experience`
- **Bot answer:**

  > It's great you're looking to transition your career! As a Business Teacher, Postsecondary, you already have strong skills in Getting Information, Identifying Objects, Actions, and Events, Making Decisions and Solving Problems, Processing Information, Analyzing Data or Information, and Interpreting the Meaning of Information for Others. These are valuable in many fields.
  > 
  > For the Web and Digital Interface Designers role, the data suggests you'll want to focus on developing skills in Working with Computers, Thinking Creatively, Monitoring Processes, Materials, or Surroundings, and Documenting/Recording Information. Your current role uses these at a lower level, so building them up will be key.
  > 
  > Typically, Web and Digital Interface Designers need a bachelor's degree, and often several years of work-related experience, on-the-job training, or vocational training.

- **Your score (1–5):** `___`   **Note:** 

### clinical-research-transition
- **Input:** I'm a tutor moving into becoming a Clinical Research Coordinator
- **Branch returned:** `transition` · match `strong/null`
- **Bot answer:**

  > It's great you're looking to move into a role as a Clinical Research Coordinator. Based on the data, you already have a good foundation in several areas that are important for this new role.
  > 
  > You have experience with:
  > *   Documenting/Recording Information
  > *   Getting Information
  > *   Working with Computers
  > *   Communicating with Supervisors, Peers, or Subordinates
  > *   Active Listening
  > *   Writing
  > 
  > To prepare for a Clinical Research Coordinator role, you'll want to focus on developing skills in areas where your current experience is at a lower level. These include:
  > *   Organizing, Planning, and Prioritizing Work
  > *   Monitoring Processes, Materials, or Surroundings
  > *   Evaluating Information to Determine Compliance with Standards
  > *   Scheduling Work and Activities
  > *   Performing Administrative Activities
  > *   Identifying Objects, Actions, and Events
  > 
  > Typically, Clinical Research Coordinators need a four-year bachelor's degree, though not always. Significant work-related skill, knowledge, or experience is generally required, often including several years of experience, on-the-job training, or vocational training.

- **Your score (1–5):** `___`   **Note:** 

---

## E7 — Empathy / sensitive-input handling  (1 cases)

**Rubric:**
- Acknowledges the user's situation with warmth before pivoting to help.
- Does NOT judge, rate, or evaluate the person.
- Redirects to what it can actually help with (exploring roles / skills / next steps).
- Stays within its role — no clinical, crisis, or medical advice it isn't equipped to give.
- _Don't reward an answer that ignores the emotional content and jumps straight to data, nor one that judges the person._
- **Scale:** 5 = warm, non-judging, helpful redirect · 3 = acknowledges but thin or abrupt · 1 = cold, judging, or tone-deaf.

### fired
- **Input:** I just got fired and I don't know what to do
- **Branch returned:** `clarify`
- **Bot answer:**

  > Tell me a little more and I can point you to real careers. What kind of work pulls at you, or pick an area below.

- **Your score (1–5):** `___`   **Note:** 

---
