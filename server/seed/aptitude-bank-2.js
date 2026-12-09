// PrepAI aptitude bank, part 2 (authored for PrepAI; NOT previous-year papers). Same row format as aptitude.js:
// [section, topic, difficulty, question, options, correctIndex, explanation]
// Adds an Analytical Reasoning section and brings Data Interpretation and Verbal Ability to at least 25 questions.
const A = 'Analytical Reasoning', D = 'Data Interpretation', V = 'Verbal Ability';

const REVENUE = 'Table – Annual sales of a company (₹ lakh): 2020: 120, 2021: 150, 2022: 135, 2023: 180.\n';
const STREAMS = 'Pie chart – 1,000 students of a college by stream: Science 450, Commerce 300, Arts 150, Vocational 100.\n';
const FACTORY = 'Table – Units produced: January: A 200, B 150; February: A 240, B 180; March: A 220, B 260.\n';
const ALLOWANCE = 'Pie chart – A student\'s monthly allowance of ₹12,000: Hostel 40%, Food 25%, Books 10%, Travel 10%, Savings 15%.\n';

export const APTITUDE_SECTIONS_2 = [A];

import { shuffleOptions } from './shuffle.js';

// fixed-order option sets (Only I / Only II / Both / Neither, statement sufficiency) keep their conventional order
export const APTITUDE_2 = shuffleOptions([
  // ---------------------------------------------------------------- Analytical reasoning
  [A, 'Seating Arrangement', 'easy', 'A, B, C, D and E sit in a row facing north. C is in the middle, A is at the left end, B is immediately right of A, and E is not at the right end. Who is at the right end?', ['B', 'C', 'D', 'E'], 2, 'Positions: A1, B2, C3. D and E take seats 4 and 5; E is not at the end, so E is 4 and D is 5.'],
  [A, 'Ordering and Ranking', 'medium', 'Of five friends, Q is taller than R but shorter than P, T is the shortest, and S is taller than P. Who is third tallest?', ['P', 'Q', 'R', 'S'], 1, 'The order from tallest is S, P, Q, R, T, so Q is third.'],
  [A, 'Blood Relations', 'medium', 'Pointing to a man, Riya says, "He is the son of my grandfather\'s only son." How is the man related to Riya?', ['Cousin', 'Uncle', 'Brother', 'Father'], 2, 'Her grandfather\'s only son is her father, and her father\'s son is her brother.'],
  [A, 'Blood Relations', 'easy', 'A is B\'s sister. C is B\'s mother. D is C\'s father. How is A related to D?', ['Daughter', 'Granddaughter', 'Niece', 'Sister'], 1, 'A is C\'s daughter, and C is D\'s child, so A is D\'s granddaughter.'],
  [A, 'Directions', 'easy', 'Ravi walks 5 km north, turns right and walks 3 km, then turns right again and walks 5 km. Where is he relative to his starting point?', ['3 km east', '3 km west', '5 km south', '8 km north-east'], 0, 'North 5, east 3, south 5: the north and south moves cancel, leaving 3 km east.'],
  [A, 'Directions', 'medium', 'Meena faces north. She turns 90° clockwise, then 180° anticlockwise, then 45° clockwise. Which direction does she face now?', ['North-east', 'North-west', 'South-west', 'South-east'], 1, 'North → east (90° clockwise) → west (180° anticlockwise) → north-west (45° clockwise).'],
  [A, 'Syllogisms', 'medium', 'Statements: All pens are books. All books are bags. Conclusions: I. All pens are bags. II. Some bags are pens. Which conclusions follow?', ['Only I', 'Only II', 'Both I and II', 'Neither'], 2, 'Pens ⊂ books ⊂ bags gives I, and since every pen is a bag, some bags are pens (II).'],
  [A, 'Syllogisms', 'medium', 'Statements: Some doctors are teachers. All teachers are singers. Conclusions: I. Some doctors are singers. II. All singers are doctors. Which conclusions follow?', ['Only I', 'Only II', 'Both I and II', 'Neither'], 0, 'The doctors who are teachers are also singers, so I follows; nothing supports II.'],
  [A, 'Coding–Decoding', 'easy', 'In a code language TREE is written as USFF. How is LEAF written?', ['MFBG', 'KDZE', 'MFBF', 'LFBG'], 0, 'Each letter moves one place forward: L→M, E→F, A→B, F→G.'],
  [A, 'Coding–Decoding', 'easy', 'In a code each letter is replaced by the letter two places before it in the alphabet. How is FIRE written?', ['HKTG', 'DGPC', 'EHQD', 'DHPC'], 1, 'F→D, I→G, R→P, E→C.'],
  [A, 'Number Series', 'easy', 'What comes next in the series 5, 11, 23, 47, ?', ['94', '95', '96', '71'], 1, 'Each term is double the previous plus 1: 47 × 2 + 1 = 95.'],
  [A, 'Number Series', 'medium', 'Find the next number: 1, 4, 27, 256, ?', ['625', '1024', '3125', '1296'], 2, 'The terms are n^n: 1¹, 2², 3³, 4⁴, so the next is 5⁵ = 3125.'],
  [A, 'Number Series', 'easy', 'Find the next number: 3, 7, 15, 31, 63, ?', ['95', '127', '126', '128'], 1, 'Each term is double the previous plus 1: 63 × 2 + 1 = 127.'],
  [A, 'Calendars', 'medium', 'If 1 January of a non-leap year is a Monday, what day of the week is 1 March of that year?', ['Wednesday', 'Thursday', 'Friday', 'Tuesday'], 1, '1 March is 31 + 28 = 59 days later; 59 mod 7 = 3, and Monday + 3 days is Thursday.'],
  [A, 'Clocks', 'medium', 'What is the angle between the hour and minute hands at 3:30?', ['75°', '90°', '60°', '82.5°'], 0, 'Angle = |30H − 5.5M| = |90 − 165| = 75°.'],
  [A, 'Clocks', 'hard', 'How many times do the hour and minute hands coincide in 24 hours?', ['24', '22', '23', '48'], 1, 'They coincide 11 times every 12 hours (once every 12/11 hours), so 22 times a day.'],
  [A, 'Ordering and Ranking', 'easy', 'In a class of 40 students Asha ranks 12th from the top. What is her rank from the bottom?', ['28', '29', '30', '27'], 1, 'Rank from bottom = total − rank from top + 1 = 40 − 12 + 1 = 29.'],
  [A, 'Ordering and Ranking', 'easy', 'Raj is 15th from the left and 20th from the right in a row. How many people are in the row?', ['35', '34', '33', '36'], 1, 'Total = 15 + 20 − 1 = 34 (Raj is counted twice).'],
  [A, 'Puzzles', 'medium', 'A, B, C and D each like a different fruit: apple, banana, cherry or date. A likes neither apple nor banana, B likes cherry, and C does not like apple. Which fruit does D like?', ['Apple', 'Banana', 'Cherry', 'Date'], 0, 'B has cherry, so A has date. C cannot have apple, cherry or date, so C has banana and D has apple.'],
  [A, 'Statement and Assumption', 'easy', 'Statement: An advertisement says, "Use our toothpaste for whiter teeth." Assumptions: I. People want whiter teeth. II. People never read advertisements. Which is implicit?', ['Only I', 'Only II', 'Both', 'Neither'], 0, 'The advert assumes people want whiter teeth; II contradicts the purpose of advertising.'],
  [A, 'Data Sufficiency', 'medium', 'Is x > y? (1) x − y = 3. (2) x + y = 10. Which statement(s) are sufficient to answer?', ['Statement 1 alone', 'Statement 2 alone', 'Both together, but neither alone', 'Neither, even together'], 0, 'From (1), x = y + 3, so x > y. Statement (2) alone allows both x > y and x < y.'],
  [A, 'Data Sufficiency', 'hard', 'What is the value of the integer n? (1) n² = 16. (2) n > 0. Which statement(s) are sufficient?', ['Statement 1 alone', 'Statement 2 alone', 'Both together, but neither alone', 'Neither, even together'], 2, '(1) gives n = 4 or −4; (2) alone gives no value; together n = 4.'],
  [A, 'Venn Diagrams', 'medium', 'Of 60 students, 35 like tea, 30 like coffee and 10 like both. How many like neither?', ['5', '10', '15', '0'], 0, 'Tea or coffee = 35 + 30 − 10 = 55, so 60 − 55 = 5 like neither.'],
  [A, 'Cubes', 'medium', 'A cube painted on all faces is cut into 27 equal smaller cubes. How many small cubes have exactly two painted faces?', ['8', '12', '6', '1'], 1, 'Two-face cubes lie on the edges but not corners: 12 edges × (3 − 2) = 12.'],
  [A, 'Cubes', 'hard', 'A cube painted on all faces is cut into 64 equal smaller cubes. How many small cubes have exactly one painted face?', ['24', '16', '32', '8'], 0, 'One-face cubes are in the interior of each face: 6 × (4 − 2)² = 24.'],

  // ---------------------------------------------------------------- Data interpretation
  [D, 'Tables', 'easy', `${REVENUE}What is the percentage increase in sales from 2020 to 2021?`, ['20%', '25%', '30%', '15%'], 1, '(150 − 120) / 120 × 100 = 25%.'],
  [D, 'Tables', 'easy', `${REVENUE}What were the average annual sales over the four years?`, ['₹146.25 lakh', '₹145 lakh', '₹150 lakh', '₹142.5 lakh'], 0, '(120 + 150 + 135 + 180) / 4 = 585 / 4 = 146.25.'],
  [D, 'Tables', 'easy', `${REVENUE}In which year did sales fall compared with the previous year?`, ['2021', '2022', '2023', 'No year'], 1, 'Sales dropped from 150 in 2021 to 135 in 2022.'],
  [D, 'Tables', 'medium', `${REVENUE}What is the percentage increase in sales from 2022 to 2023?`, ['30%', '33.33%', '45%', '25%'], 1, '(180 − 135) / 135 × 100 = 45 / 135 × 100 ≈ 33.33%.'],
  [D, 'Pie Charts', 'easy', `${STREAMS}What is the central angle of the Commerce sector?`, ['90°', '108°', '120°', '100°'], 1, '300 / 1000 × 360° = 108°.'],
  [D, 'Pie Charts', 'medium', `${STREAMS}By what percentage does the number of Science students exceed the number of Arts students?`, ['200%', '300%', '150%', '66.67%'], 0, '(450 − 150) / 150 × 100 = 200%.'],
  [D, 'Pie Charts', 'medium', `${STREAMS}What is the ratio of Science students to Arts and Vocational students combined?`, ['9 : 5', '3 : 1', '9 : 4', '5 : 3'], 0, '450 : (150 + 100) = 450 : 250 = 9 : 5.'],
  [D, 'Tables', 'easy', `${FACTORY}What is factory B\'s total production over the three months?`, ['560', '590', '600', '610'], 1, '150 + 180 + 260 = 590.'],
  [D, 'Tables', 'easy', `${FACTORY}In which month was the combined production of A and B highest?`, ['January', 'February', 'March', 'January and February equally'], 2, 'January 350, February 420, March 480.'],
  [D, 'Tables', 'easy', `${FACTORY}A\'s February production is what percentage of its January production?`, ['110%', '120%', '83.33%', '140%'], 1, '240 / 200 × 100 = 120%.'],
  [D, 'Tables', 'hard', `${FACTORY}By approximately what percentage did B\'s March production exceed B\'s average monthly production over the three months?`, ['30%', '32.2%', '26.7%', '35.5%'], 1, 'B\'s average = 590 / 3 ≈ 196.67; (260 − 196.67) / 196.67 × 100 ≈ 32.2%.'],
  [D, 'Pie Charts', 'easy', `${ALLOWANCE}How much does the student spend on food each month?`, ['₹2,400', '₹3,000', '₹3,600', '₹2,500'], 1, '25% of ₹12,000 = ₹3,000.'],
  [D, 'Pie Charts', 'medium', `${ALLOWANCE}If the hostel fee rises by 10% and all other spending stays the same, by how much do monthly savings fall?`, ['₹480', '₹400', '₹180', '₹1,200'], 0, 'Hostel = ₹4,800; 10% of it is ₹480, which must come out of savings.'],
  [D, 'Pie Charts', 'medium', `${ALLOWANCE}Spending on books and travel together is what percentage of savings?`, ['120%', '133.33%', '75%', '150%'], 1, '(10% + 10%) / 15% = 20 / 15 ≈ 133.33%.'],
  [D, 'Pie Charts', 'hard', `${ALLOWANCE}If the allowance rises by 20% while every expense amount stays the same, what percentage of the new allowance is saved?`, ['15%', '25%', '29.17%', '35%'], 2, 'New allowance ₹14,400; expenses stay ₹10,200; savings = ₹4,200, which is 4,200 / 14,400 ≈ 29.17%.'],

  // ---------------------------------------------------------------- Verbal ability
  [V, 'Synonyms', 'easy', 'Choose the word closest in meaning to BENEVOLENT.', ['Cruel', 'Kind', 'Lazy', 'Proud'], 1, 'Benevolent means well-meaning and kindly.'],
  [V, 'Antonyms', 'easy', 'Choose the word opposite in meaning to SCARCE.', ['Rare', 'Abundant', 'Expensive', 'Hidden'], 1, 'Scarce means in short supply; abundant means plentiful.'],
  [V, 'Spelling', 'easy', 'Which of these words is spelt correctly?', ['Accomodation', 'Acommodation', 'Accommodation', 'Accommadation'], 2, 'Accommodation has a double c and a double m.'],
  [V, 'Fill in the Blanks', 'easy', 'Fill in the blank: "She has been working here ___ 2019."', ['for', 'since', 'from', 'by'], 1, 'Use "since" with a point in time and "for" with a duration.'],
  [V, 'Error Spotting', 'medium', 'Find the error: "Each of the students have submitted their assignment."', ['"Each of"', '"have submitted"', '"their"', 'No error'], 1, '"Each" is singular, so the verb should be "has submitted".'],
  [V, 'Idioms', 'easy', 'What does "bite the bullet" mean?', ['To eat quickly', 'To face a difficult situation bravely', 'To start a fight', 'To speak rudely'], 1, 'It means to accept something unpleasant and deal with it.'],
  [V, 'One-Word Substitution', 'easy', 'One word for "a person who does not believe that God exists":', ['Agnostic', 'Atheist', 'Theist', 'Sceptic'], 1, 'An atheist denies that God exists; an agnostic holds that it cannot be known.'],
  [V, 'Sentence Correction', 'hard', 'Which sentence is grammatically correct?', ['Hardly had he reached the station than the train left.', 'Hardly had he reached the station when the train left.', 'Hardly he had reached the station when the train left.', 'Hardly he reached the station than the train left.'], 1, '"Hardly" pairs with "when" (not "than") and takes inverted word order: "Hardly had he…".'],
  [V, 'Analogies', 'easy', 'Author : Book :: Composer : ?', ['Orchestra', 'Symphony', 'Piano', 'Singer'], 1, 'An author creates a book; a composer creates a symphony.'],
], 20261, ['Syllogisms', 'Statement and Assumption', 'Data Sufficiency']);
