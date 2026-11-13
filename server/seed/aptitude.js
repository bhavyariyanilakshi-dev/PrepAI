// PrepAI seed aptitude bank (authored for PrepAI; NOT previous-year papers).
// Previous-year / company-tagged questions are added by an admin through Admin → Questions → Import.
// Row format: [section, topic, difficulty, question, options, correctIndex, explanation]
const Q = 'Quantitative Aptitude', L = 'Logical Reasoning', V = 'Verbal Ability', D = 'Data Interpretation';

const SALES = 'Table – Units sold by a company: 2020: 400, 2021: 500, 2022: 450, 2023: 600.\n';
const BUDGET = 'Pie chart – Monthly budget of a family earning ₹40,000: Rent 30%, Food 25%, Education 15%, Transport 10%, Savings 20%.\n';
const DEPT = 'Bar chart – Students per department: CSE 120, ECE 90, MECH 60, CIVIL 30.\n';
const RC = 'Passage: "Remote work has grown rapidly. While it offers flexibility and eliminates commuting, it can also blur the boundary between work and personal life, leading some employees to work longer hours."\n';

export const APTITUDE = [
  // ---------------- Quantitative: Percentages
  [Q, 'Percentages', 'easy', 'If 20% of a number is 50, what is the number?', ['200', '250', '300', '225'], 1, 'Number = 50 ÷ 0.20 = 250.'],
  [Q, 'Percentages', 'medium', 'The price of an item is increased by 20% and then decreased by 20%. What is the net change?', ['No change', '4% increase', '4% decrease', '2% decrease'], 2, 'Net factor = 1.20 × 0.80 = 0.96, i.e. a 4% decrease. Equal % up and down always gives a net loss of (x²/100)%.'],
  [Q, 'Percentages', 'medium', "A's salary is 25% more than B's. By what percent is B's salary less than A's?", ['25%', '20%', '15%', '30%'], 1, 'Let B = 100, A = 125. B is less by 25/125 × 100 = 20%.'],
  [Q, 'Percentages', 'hard', "A town's population of 10,000 increases by 10% in the first year and decreases by 10% in the second year. What is the population after 2 years?", ['10,000', '9,900', '10,100', '9,800'], 1, '10,000 × 1.1 × 0.9 = 9,900.'],
  // Profit & loss
  [Q, 'Profit and Loss', 'easy', 'An article bought for ₹400 is sold for ₹500. What is the profit percentage?', ['20%', '25%', '30%', '15%'], 1, 'Profit = 100; Profit% = 100/400 × 100 = 25% (always on cost price).'],
  [Q, 'Profit and Loss', 'medium', 'A shopkeeper marks goods 40% above cost price and gives a 10% discount. What is his profit percentage?', ['30%', '26%', '24%', '36%'], 1, 'SP = 1.40 × 0.90 = 1.26 × CP, so profit = 26%.'],
  [Q, 'Profit and Loss', 'medium', 'By selling an article for ₹720, a man loses 10%. At what price should he sell it to gain 10%?', ['₹800', '₹864', '₹880', '₹792'], 2, 'CP = 720 / 0.9 = 800. For 10% gain, SP = 800 × 1.1 = ₹880.'],
  [Q, 'Profit and Loss', 'hard', 'A man sells two articles at ₹990 each, gaining 10% on one and losing 10% on the other. What is his overall result?', ['No profit, no loss', '1% gain', '1% loss', '2% loss'], 2, 'CPs: 990/1.1 = 900 and 990/0.9 = 1100; total CP 2000, total SP 1980 → loss 20 = 1%.'],
  // Time & work
  [Q, 'Time and Work', 'easy', 'A can finish a job in 10 days and B in 15 days. In how many days can they finish it together?', ['5', '6', '8', '12.5'], 1, 'Combined rate = 1/10 + 1/15 = 5/30 = 1/6 → 6 days.'],
  [Q, 'Time and Work', 'medium', 'A and B together finish a job in 12 days. A alone takes 20 days. How long does B alone take?', ['24 days', '30 days', '32 days', '28 days'], 1, "B's rate = 1/12 − 1/20 = 2/60 = 1/30 → 30 days."],
  [Q, 'Time and Work', 'medium', '12 men can complete a work in 18 days. In how many days can 18 men complete it?', ['10', '12', '15', '27'], 1, 'Men × days is constant: 12 × 18 = 216 = 18 × d → d = 12.'],
  [Q, 'Time and Work', 'hard', 'A can do a work in 12 days and B in 18 days. They work together for 4 days and then A leaves. In how many days will B finish the remaining work?', ['6', '8', '9', '10'], 1, 'Together 4 days: 4 × (1/12 + 1/18) = 4 × 5/36 = 5/9. Remaining 4/9 at B\'s rate 1/18 → 8 days.'],
  // Time, speed & distance
  [Q, 'Time, Speed and Distance', 'easy', 'A car covers 180 km in 3 hours. What is its speed?', ['50 km/h', '60 km/h', '70 km/h', '54 km/h'], 1, 'Speed = 180 / 3 = 60 km/h.'],
  [Q, 'Time, Speed and Distance', 'easy', 'Convert 72 km/h into m/s.', ['18 m/s', '20 m/s', '25 m/s', '22 m/s'], 1, 'Multiply by 5/18: 72 × 5/18 = 20 m/s.'],
  [Q, 'Time, Speed and Distance', 'medium', 'A 150 m long train passes a pole in 15 seconds. What is its speed in km/h?', ['30', '36', '45', '54'], 1, 'Speed = 150/15 = 10 m/s = 10 × 18/5 = 36 km/h.'],
  [Q, 'Time, Speed and Distance', 'medium', 'A person goes to a place at 40 km/h and returns at 60 km/h. What is the average speed for the whole journey?', ['50 km/h', '48 km/h', '45 km/h', '52 km/h'], 1, 'For equal distances, average speed = 2xy/(x+y) = 2×40×60/100 = 48 km/h.'],
  [Q, 'Time, Speed and Distance', 'hard', 'Two trains 120 m and 180 m long run in opposite directions at 50 km/h and 40 km/h. How long do they take to cross each other?', ['10 s', '12 s', '15 s', '18 s'], 1, 'Relative speed = 90 km/h = 25 m/s; distance = 300 m; time = 12 s.'],
  [Q, 'Time, Speed and Distance', 'hard', 'A boat\'s speed in still water is 15 km/h and the stream flows at 3 km/h. How long does it take to go 36 km downstream and come back?', ['4 hours', '5 hours', '4.5 hours', '6 hours'], 1, 'Downstream 18 km/h → 2 h; upstream 12 km/h → 3 h; total 5 h.'],
  // Ratio & proportion
  [Q, 'Ratios and Proportions', 'easy', 'Divide ₹720 in the ratio 3 : 5. What is the larger share?', ['₹400', '₹450', '₹480', '₹270'], 1, '720 ÷ 8 = 90 per part; larger share = 5 × 90 = ₹450.'],
  [Q, 'Ratios and Proportions', 'medium', 'If A : B = 2 : 3 and B : C = 4 : 5, find A : B : C.', ['2 : 3 : 5', '8 : 12 : 15', '4 : 6 : 5', '8 : 12 : 10'], 1, 'Make B common (LCM 12): A:B = 8:12, B:C = 12:15 → 8 : 12 : 15.'],
  [Q, 'Ratios and Proportions', 'medium', 'The ratio of the present ages of A and B is 3 : 4. After 5 years it will be 4 : 5. What is A\'s present age?', ['12', '15', '18', '20'], 1, '(3x+5)/(4x+5) = 4/5 → 15x+25 = 16x+20 → x = 5, so A = 15.'],
  [Q, 'Ratios and Proportions', 'hard', 'A 60-litre mixture has milk and water in the ratio 2 : 1. How much water must be added to make the ratio 1 : 2?', ['40 L', '60 L', '50 L', '80 L'], 1, 'Milk 40 L, water 20 L. For 1:2 water must be 80 L, so add 60 L.'],
  // Averages
  [Q, 'Averages', 'easy', 'The average of 5 numbers is 20. When one number is removed, the average of the rest is 18. Which number was removed?', ['22', '28', '25', '30'], 1, 'Total 100; remaining 4 × 18 = 72; removed = 28.'],
  [Q, 'Averages', 'easy', 'What is the average of the first 10 natural numbers?', ['5', '5.5', '6', '10'], 1, 'Sum = 55; average = 5.5 (or (1+10)/2).'],
  [Q, 'Averages', 'medium', 'The average age of 30 students is 15. When the teacher\'s age is included, the average becomes 16. What is the teacher\'s age?', ['31', '46', '45', '40'], 1, '31 × 16 − 30 × 15 = 496 − 450 = 46.'],
  [Q, 'Averages', 'hard', 'A batsman scores 70 in his 17th innings and increases his average by 2. What is his new average?', ['36', '38', '40', '34'], 1, '16a + 70 = 17(a + 2) → a = 36; new average = 38.'],
  // Probability
  [Q, 'Probability', 'easy', 'Two dice are thrown. What is the probability that the sum is 7?', ['1/6', '1/9', '5/36', '7/36'], 0, 'Favourable pairs: (1,6),(2,5),(3,4),(4,3),(5,2),(6,1) = 6 of 36 → 1/6.'],
  [Q, 'Probability', 'medium', 'A card is drawn from a standard deck of 52. What is the probability that it is a king or a heart?', ['17/52', '4/13', '1/4', '1/13'], 1, '13 hearts + 4 kings − 1 king of hearts = 16; 16/52 = 4/13.'],
  [Q, 'Probability', 'medium', 'A bag has 4 red and 6 blue balls. Two balls are drawn without replacement. What is the probability that both are red?', ['4/25', '2/15', '1/5', '6/45'], 1, '(4/10) × (3/9) = 12/90 = 2/15.'],
  [Q, 'Probability', 'hard', 'Three fair coins are tossed. What is the probability of getting at least two heads?', ['3/8', '1/2', '5/8', '1/4'], 1, 'HHT, HTH, THH, HHH = 4 of 8 outcomes → 1/2.'],
  // Permutations & combinations
  [Q, 'Permutations and Combinations', 'easy', 'In how many ways can the letters of the word "CAT" be arranged?', ['3', '6', '9', '27'], 1, '3! = 6.'],
  [Q, 'Permutations and Combinations', 'medium', 'In how many ways can 3 people be chosen from 7?', ['21', '35', '210', '42'], 1, '7C3 = 7×6×5 / 3! = 35.'],
  [Q, 'Permutations and Combinations', 'medium', 'How many distinct arrangements of the word "LEVEL" are possible?', ['60', '30', '120', '20'], 1, '5! / (2! × 2!) = 120 / 4 = 30 (L and E each repeat twice).'],
  [Q, 'Permutations and Combinations', 'hard', 'In how many ways can 5 people be seated around a round table?', ['120', '24', '60', '20'], 1, 'Circular arrangements = (n − 1)! = 4! = 24.'],
  [Q, 'Permutations and Combinations', 'hard', 'A committee of 3 men and 2 women is to be formed from 6 men and 4 women. How many ways?', ['60', '120', '210', '240'], 1, '6C3 × 4C2 = 20 × 6 = 120.'],
  // Number system
  [Q, 'Number Systems', 'easy', 'What is the LCM of 12 and 18?', ['6', '36', '72', '216'], 1, '12 = 2²×3, 18 = 2×3² → LCM = 2²×3² = 36.'],
  [Q, 'Number Systems', 'easy', 'Which of the following is a prime number?', ['91', '87', '97', '51'], 2, '91 = 7×13, 87 = 3×29, 51 = 3×17; 97 has no divisors other than 1 and itself.'],
  [Q, 'Number Systems', 'medium', 'What is the HCF of 84 and 126?', ['14', '21', '42', '63'], 2, '84 = 2²×3×7, 126 = 2×3²×7 → HCF = 2×3×7 = 42.'],
  [Q, 'Number Systems', 'medium', 'What is the unit digit of 7^23?', ['7', '9', '3', '1'], 2, 'Unit digits of powers of 7 cycle 7, 9, 3, 1. 23 mod 4 = 3 → 3.'],
  [Q, 'Number Systems', 'medium', 'What is the remainder when 2^10 is divided by 7?', ['1', '2', '4', '3'], 1, '2^10 = 1024 = 7 × 146 + 2.'],
  [Q, 'Number Systems', 'hard', 'How many numbers from 1 to 100 are divisible by 3 or 5?', ['45', '47', '53', '50'], 1, '33 (by 3) + 20 (by 5) − 6 (by 15) = 47.'],
  // Interest
  [Q, 'Simple and Compound Interest', 'easy', 'What is the simple interest on ₹5,000 at 8% per annum for 3 years?', ['₹1,000', '₹1,200', '₹1,400', '₹1,500'], 1, 'SI = P×R×T/100 = 5000×8×3/100 = ₹1,200.'],
  [Q, 'Simple and Compound Interest', 'medium', 'What is the compound interest on ₹10,000 at 10% per annum for 2 years, compounded annually?', ['₹2,000', '₹2,100', '₹2,200', '₹2,010'], 1, 'Amount = 10000 × 1.1² = 12,100 → CI = ₹2,100.'],
  [Q, 'Simple and Compound Interest', 'hard', 'What is the difference between compound and simple interest on ₹2,000 for 2 years at 5% per annum?', ['₹10', '₹5', '₹2.50', '₹20'], 1, 'For 2 years, CI − SI = P(R/100)² = 2000 × 0.0025 = ₹5.'],

  // ---------------- Logical reasoning
  [L, 'Number Series', 'easy', 'Find the next number: 2, 6, 12, 20, 30, ?', ['40', '42', '44', '36'], 1, 'Differences are 4, 6, 8, 10, so the next difference is 12 → 42 (also n×(n+1)).'],
  [L, 'Number Series', 'easy', 'Find the next number: 3, 9, 27, 81, ?', ['162', '243', '324', '135'], 1, 'Each term is multiplied by 3 → 243.'],
  [L, 'Number Series', 'medium', 'Find the next number: 2, 3, 5, 9, 17, ?', ['31', '33', '35', '25'], 1, 'Differences double: 1, 2, 4, 8, 16 → 33.'],
  [L, 'Number Series', 'hard', 'Find the next number: 5, 11, 23, 47, ?', ['94', '95', '93', '96'], 1, 'Each term = previous × 2 + 1 → 47 × 2 + 1 = 95.'],
  [L, 'Number Series', 'medium', 'Find the odd one out: 8, 27, 64, 100, 125', ['27', '64', '100', '125'], 2, 'All others are perfect cubes (2³, 3³, 4³, 5³); 100 is not.'],
  [L, 'Coding and Decoding', 'easy', 'If CAT is coded as DBU, how is DOG coded?', ['EPH', 'EOH', 'CNF', 'DPH'], 0, 'Each letter shifts +1: D→E, O→P, G→H.'],
  [L, 'Coding and Decoding', 'medium', 'If APPLE is written as ELPPA, how is MANGO written?', ['OGNAM', 'ONGAM', 'GOMAN', 'OGMAN'], 0, 'The word is reversed.'],
  [L, 'Coding and Decoding', 'medium', 'If A = 1, B = 2, …, Z = 26, what is the sum of the letter values of "BEAD"?', ['10', '12', '14', '11'], 1, 'B(2) + E(5) + A(1) + D(4) = 12.'],
  [L, 'Coding and Decoding', 'hard', 'If ROSE is coded as TQUG (each letter shifted forward by 2), how is LILY coded?', ['NKNA', 'NKNZ', 'MJMA', 'NKMA'], 0, 'L→N, I→K, L→N, Y→A (wraps around after Z).'],
  [L, 'Blood Relations', 'easy', 'Pointing to a man, Riya says, "He is the son of my mother\'s only son." How is the man related to Riya?', ['Brother', 'Nephew', 'Son', 'Cousin'], 1, "Riya's mother's only son is Riya's brother; his son is Riya's nephew."],
  [L, 'Blood Relations', 'medium', 'A is the father of B. B is the sister of C. D is the mother of A. How is C related to D?', ['Grandson', 'Granddaughter', 'Grandchild', 'Daughter'], 2, "C is A's child and D is A's mother, so C is D's grandchild. C's gender is not given."],
  [L, 'Blood Relations', 'medium', 'P is the husband of Q, and R is the mother of P. How is R related to Q?', ['Mother', 'Sister-in-law', 'Mother-in-law', 'Aunt'], 2, "R is the mother of Q's husband → mother-in-law."],
  [L, 'Blood Relations', 'hard', "B is the son of A's father's sister. How is B related to A?", ['Brother', 'Cousin', 'Nephew', 'Uncle'], 1, "A's father's sister is A's aunt; her son is A's cousin."],
  [L, 'Directions', 'easy', 'You walk 5 km north, then turn right and walk 3 km. Which direction are you facing now?', ['North', 'East', 'West', 'South'], 1, 'Turning right from north means facing east.'],
  [L, 'Directions', 'medium', 'A man walks 10 m south, turns left and walks 10 m, then turns left again and walks 10 m. Where is he relative to the start?', ['10 m West', '10 m East', '20 m South', 'At the start'], 1, 'South 10 → left (east) 10 → left (north) 10: he ends 10 m east of the start.'],
  [L, 'Directions', 'medium', 'A person faces north, turns 90° clockwise and then 180° anticlockwise. Which direction does he face?', ['East', 'West', 'South', 'North'], 1, 'North → (90° clockwise) East → (180°) West.'],
  [L, 'Directions', 'hard', 'Ravi walks 6 km east and then 8 km north. What is his shortest distance from the starting point?', ['14 km', '10 km', '12 km', '8 km'], 1, 'By Pythagoras: √(6² + 8²) = 10 km.'],
  [L, 'Seating Arrangements', 'medium', 'Five friends A, B, C, D and E sit in a row facing north. C is in the middle. A is immediately to the left of C. B is at the right end. E is not at the left end. Who is at the left end?', ['A', 'D', 'E', 'B'], 1, 'Positions 1–5 from left: C=3, A=2, B=5. E is not at 1, so E=4 and D=1.'],
  [L, 'Seating Arrangements', 'easy', 'In a row of 40 students, Ram is 12th from the left. What is his position from the right?', ['28th', '29th', '30th', '27th'], 1, 'Position from right = 40 − 12 + 1 = 29.'],
  [L, 'Seating Arrangements', 'medium', 'Meena is 7th from the top and 28th from the bottom in a class ranking. How many students are in the class?', ['35', '34', '36', '33'], 1, 'Total = 7 + 28 − 1 = 34.'],
  [L, 'Puzzles', 'medium', 'What is the angle between the hour and minute hands of a clock at 3:15?', ['0°', '7.5°', '15°', '22.5°'], 1, 'Angle = |30H − 5.5M| = |90 − 82.5| = 7.5°.'],
  [L, 'Puzzles', 'hard', 'How many times do the hour and minute hands of a clock coincide in 24 hours?', ['24', '22', '23', '20'], 1, 'They coincide 11 times every 12 hours → 22 times in 24 hours.'],
  [L, 'Puzzles', 'medium', 'If today is Monday, what day will it be after 61 days?', ['Friday', 'Saturday', 'Sunday', 'Thursday'], 1, '61 mod 7 = 5; Monday + 5 days = Saturday.'],
  [L, 'Puzzles', 'hard', '1 January 2023 was a Sunday. What day was 1 January 2024?', ['Sunday', 'Monday', 'Tuesday', 'Saturday'], 1, '2023 is not a leap year (365 days = 52 weeks + 1 day) → Monday.'],
  [L, 'Syllogisms', 'easy', 'Statements: All cats are animals. All animals are living beings.\nConclusions: I. All cats are living beings. II. Some living beings are cats.', ['Only I follows', 'Only II follows', 'Both I and II follow', 'Neither follows'], 2, 'Cats ⊂ animals ⊂ living beings, so I follows; II is the converse of I and also follows.'],
  [L, 'Syllogisms', 'medium', 'Statements: Some pens are books. All books are papers.\nConclusions: I. Some pens are papers. II. All papers are pens.', ['Only I follows', 'Only II follows', 'Both follow', 'Neither follows'], 0, 'The pens that are books are also papers, so I follows. Nothing says every paper is a pen.'],
  [L, 'Syllogisms', 'hard', 'Statements: No dog is a cat. All cats are pets.\nConclusions: I. No dog is a pet. II. Some pets are not dogs.', ['Only I follows', 'Only II follows', 'Both follow', 'Neither follows'], 1, 'Cats are pets and no cat is a dog, so some pets (the cats) are not dogs. Dogs could still be pets, so I does not follow.'],
  [L, 'Logical Deductions', 'medium', 'All punctual employees get a bonus. Ravi got a bonus. Which statement is definitely true?', ['Ravi is punctual', 'Ravi is not punctual', 'Ravi may or may not be punctual', 'Only punctual employees get bonuses'], 2, 'The rule says punctual → bonus, not bonus → punctual. Others could also get bonuses.'],
  [L, 'Logical Deductions', 'easy', 'Find the odd one out: Apple, Mango, Potato, Banana', ['Apple', 'Mango', 'Potato', 'Banana'], 2, 'Potato is a vegetable (tuber); the others are fruits.'],
  [L, 'Logical Deductions', 'easy', 'Book : Author :: Painting : ?', ['Canvas', 'Painter', 'Gallery', 'Brush'], 1, 'An author creates a book; a painter creates a painting.'],

  // ---------------- Verbal ability
  [V, 'Grammar', 'easy', 'Choose the correct word: She ___ to school every day.', ['go', 'goes', 'going', 'gone'], 1, 'Third-person singular in simple present takes "goes".'],
  [V, 'Grammar', 'medium', 'Choose the correct word: Neither the teacher nor the students ___ present.', ['was', 'were', 'is', 'has been'], 1, 'With "neither…nor", the verb agrees with the nearer subject ("students", plural) → were.'],
  [V, 'Grammar', 'medium', 'Identify the error: "Each of the boys have finished their work."', ['Each of', 'the boys', 'have finished', 'No error'], 2, '"Each" is singular, so it should be "has finished".'],
  [V, 'Grammar', 'easy', 'Choose the correct preposition: He is good ___ mathematics.', ['in', 'at', 'on', 'with'], 1, 'The idiom is "good at" a subject or skill.'],
  [V, 'Vocabulary', 'easy', 'Choose the synonym of ABUNDANT.', ['Scarce', 'Plentiful', 'Rare', 'Empty'], 1, 'Abundant means existing in large quantities — plentiful.'],
  [V, 'Synonyms and Antonyms', 'medium', 'Choose the synonym of METICULOUS.', ['Careless', 'Thorough', 'Quick', 'Lazy'], 1, 'Meticulous means showing great attention to detail — thorough.'],
  [V, 'Synonyms and Antonyms', 'medium', 'Choose the antonym of BENEVOLENT.', ['Kind', 'Generous', 'Malevolent', 'Charitable'], 2, 'Benevolent means well-meaning; its opposite is malevolent (wishing harm).'],
  [V, 'Synonyms and Antonyms', 'medium', 'Choose the antonym of TRANSPARENT.', ['Clear', 'Opaque', 'Visible', 'Bright'], 1, 'Transparent lets light through; opaque does not.'],
  [V, 'Synonyms and Antonyms', 'hard', 'Choose the synonym of EPHEMERAL.', ['Eternal', 'Short-lived', 'Ancient', 'Heavy'], 1, 'Ephemeral means lasting a very short time.'],
  [V, 'Synonyms and Antonyms', 'hard', 'Choose the synonym of UBIQUITOUS.', ['Rare', 'Omnipresent', 'Unique', 'Hidden'], 1, 'Ubiquitous means present everywhere — omnipresent.'],
  [V, 'Vocabulary', 'medium', 'One word for "a person who speaks many languages":', ['Linguist', 'Polyglot', 'Bilingual', 'Orator'], 1, 'A polyglot knows and uses several languages. (A linguist studies language scientifically.)'],
  [V, 'Vocabulary', 'medium', 'What does the idiom "break the ice" mean?', ['To start a fight', 'To initiate conversation in an awkward situation', 'To give up', 'To solve a hard problem'], 1, '"Break the ice" means to ease tension and start a conversation.'],
  [V, 'Sentence Correction', 'medium', 'Choose the correct sentence.', ['I have been living here since five years.', 'I am living here since five years.', 'I have been living here for five years.', 'I live here from five years.'], 2, 'Use "for" with a duration and "since" with a point in time.'],
  [V, 'Sentence Correction', 'easy', 'Choose the correct sentence.', ['He did not knew the answer.', 'He did not know the answer.', 'He does not knew the answer.', 'He not knew the answer.'], 1, 'After the auxiliary "did", use the base form of the verb: "know".'],
  [V, 'Sentence Correction', 'hard', 'Choose the correct word: The number of applicants ___ increased this year.', ['have', 'has', 'are', 'were'], 1, '"The number of" is singular (it refers to one number) → has. ("A number of" would be plural.)'],
  [V, 'Para Jumbles', 'medium', 'Arrange into a logical order:\nP: He opened the door.\nQ: He heard a knock.\nR: A stranger stood outside.\nS: He was reading a book.', ['SQPR', 'QSPR', 'SPQR', 'QPSR'], 0, 'He was reading (S) → heard a knock (Q) → opened the door (P) → saw a stranger (R).'],
  [V, 'Para Jumbles', 'hard', 'Arrange into a logical order:\nP: Finally, the results were published.\nQ: The students appeared for the exam.\nR: The answer papers were evaluated.\nS: The exam schedule was announced.', ['SQRP', 'QSRP', 'SRQP', 'QRSP'], 0, 'Announcement (S) → exam (Q) → evaluation (R) → results (P, signalled by "Finally").'],
  [V, 'Reading Comprehension', 'medium', RC + 'According to the passage, a drawback of remote work is:', ['Higher commuting costs', 'Reduced flexibility', 'Blurred boundaries between work and personal life', 'Lower salaries'], 2, 'The passage says remote work "can blur the boundary between work and personal life".'],
  [V, 'Reading Comprehension', 'medium', RC + 'As used in the passage, the word "blur" most nearly means:', ['Sharpen', 'Make unclear', 'Remove', 'Strengthen'], 1, 'To blur a boundary is to make it less distinct.'],
  [V, 'Vocabulary', 'medium', 'Choose the correctly spelt word.', ['Accomodate', 'Acommodate', 'Accommodate', 'Acomodate'], 2, '"Accommodate" has double c and double m.'],
  [V, 'Grammar', 'medium', 'Choose the correct passive form of: "The chef cooked the meal."', ['The meal is cooked by the chef.', 'The meal was cooked by the chef.', 'The meal has been cooked by the chef.', 'The chef was cooked by the meal.'], 1, 'Simple past active → "was + past participle" in the passive.'],

  // ---------------- Data interpretation
  [D, 'Tables', 'easy', SALES + 'What is the percentage increase in units sold from 2020 to 2021?', ['20%', '25%', '15%', '100%'], 1, '(500 − 400)/400 × 100 = 25%.'],
  [D, 'Tables', 'medium', SALES + 'What is the average number of units sold per year?', ['475', '487.5', '500', '462.5'], 1, '(400 + 500 + 450 + 600)/4 = 1950/4 = 487.5.'],
  [D, 'Tables', 'medium', SALES + 'In which year was the increase over the previous year the largest?', ['2021', '2022', '2023', '2020'], 2, '2021: +100, 2022: −50, 2023: +150 → 2023.'],
  [D, 'Tables', 'hard', SALES + 'What is the percentage decrease in units sold from 2021 to 2022?', ['5%', '10%', '11.1%', '50%'], 1, '(500 − 450)/500 × 100 = 10%.'],
  [D, 'Charts', 'easy', BUDGET + 'How much does the family spend on food?', ['₹8,000', '₹10,000', '₹12,000', '₹6,000'], 1, '25% of 40,000 = ₹10,000.'],
  [D, 'Charts', 'medium', BUDGET + 'By how much do savings exceed transport spending?', ['₹2,000', '₹4,000', '₹6,000', '₹8,000'], 1, '(20% − 10%) × 40,000 = ₹4,000.'],
  [D, 'Charts', 'medium', BUDGET + 'What is the central angle of the Rent sector in the pie chart?', ['90°', '108°', '120°', '72°'], 1, '30% of 360° = 108°.'],
  [D, 'Graphs', 'easy', DEPT + 'What is the ratio of CSE to CIVIL students?', ['3 : 1', '4 : 1', '2 : 1', '6 : 1'], 1, '120 : 30 = 4 : 1.'],
  [D, 'Graphs', 'medium', DEPT + 'What percentage of all students are in ECE?', ['25%', '30%', '33.3%', '20%'], 1, 'Total = 300; 90/300 × 100 = 30%.'],
  [D, 'Case-based Interpretation', 'hard', "Case: A firm's revenue was ₹50 lakh and its costs ₹40 lakh in Year 1. In Year 2 revenue grew by 20% and costs grew by 10%. What was the Year 2 profit?", ['₹10 lakh', '₹14 lakh', '₹16 lakh', '₹12 lakh'], 2, 'Revenue 60, costs 44 → profit ₹16 lakh.'],
];
