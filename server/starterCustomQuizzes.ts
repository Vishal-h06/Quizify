export interface StarterQuizQuestionSeed {
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
}

export interface StarterCustomQuizSeed {
  slug: string;
  title: string;
  description: string;
  coverImageUrl: string;
  categoryId: string;
  categoryName: string;
  difficulty: 'easy' | 'medium' | 'hard';
  shareCode: string;
  questions: StarterQuizQuestionSeed[];
}

export const STARTER_CUSTOM_QUIZZES: StarterCustomQuizSeed[] = [
  {
    slug: 'general-knowledge',
    title: 'General Knowledge',
    description:
      'A 10-question multiple-choice challenge covering world capitals, landmarks, science facts, literature, and everyday trivia.',
    coverImageUrl:
      'https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=1000&q=80',
    categoryId: 'general-knowledge',
    categoryName: 'General Knowledge',
    difficulty: 'medium',
    shareCode: 'QM-GENK10',
    questions: [
      {
        text: 'What is the capital city of Canada?',
        options: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'],
        correctIndex: 2,
        explanation: 'Ottawa, located in Ontario along the Ottawa River, has been Canada’s capital since 1857.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which planet in our solar system is known as the "Morning Star" and is the hottest planet overall?',
        options: ['Mercury', 'Venus', 'Mars', 'Jupiter'],
        correctIndex: 1,
        explanation: 'Venus has a thick carbon dioxide atmosphere that creates a runaway greenhouse effect, making it hotter than Mercury.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Who painted the Mona Lisa?',
        options: ['Michelangelo', 'Raphael', 'Leonardo da Vinci', 'Donatello'],
        correctIndex: 2,
        explanation: 'Leonardo da Vinci began painting the Mona Lisa in Florence around 1503; it now hangs in the Louvre.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which is the longest river in South America?',
        options: ['Orinoco River', 'Paraná River', 'Amazon River', 'São Francisco River'],
        correctIndex: 2,
        explanation: 'The Amazon River stretches roughly 6,400 km across South America and carries the largest water volume on Earth.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'How many continents are there on Earth?',
        options: ['Five', 'Six', 'Seven', 'Eight'],
        correctIndex: 2,
        explanation: 'The seven continents are Africa, Antarctica, Asia, Europe, North America, Oceania (Australia), and South America.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which chemical element has the symbol "O" on the periodic table?',
        options: ['Osmium', 'Oxygen', 'Oganesson', 'Gold'],
        correctIndex: 1,
        explanation: 'Oxygen has atomic number 8 and the chemical symbol O.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In which country would you find the ancient monument of Machu Picchu?',
        options: ['Mexico', 'Chile', 'Peru', 'Bolivia'],
        correctIndex: 2,
        explanation: 'Machu Picchu is a 15th-century Incan citadel perched high in the Andes Mountains of Peru.',
        difficulty: 'medium',
        points: 10,
      },
      {
        text: 'Which ocean is the smallest and shallowest of the world’s five major oceans?',
        options: ['Indian Ocean', 'Southern Ocean', 'Arctic Ocean', 'Atlantic Ocean'],
        correctIndex: 2,
        explanation: 'The Arctic Ocean surrounds the North Pole and is the smallest and shallowest major ocean.',
        difficulty: 'medium',
        points: 10,
      },
      {
        text: 'What is the currency of Japan?',
        options: ['Won', 'Yuan', 'Yen', 'Baht'],
        correctIndex: 2,
        explanation: 'The Japanese yen (JPY, ¥) has been Japan’s official currency since 1871.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Who wrote the play "Romeo and Juliet"?',
        options: ['Charles Dickens', 'William Shakespeare', 'Christopher Marlowe', 'Oscar Wilde'],
        correctIndex: 1,
        explanation: 'William Shakespeare wrote Romeo and Juliet early in his career around 1595.',
        difficulty: 'easy',
        points: 10,
      },
    ],
  },
  {
    slug: 'sports',
    title: 'Sports',
    description:
      'Test your knowledge of global sports with 10 multiple-choice questions on football, cricket, tennis, basketball, athletics, and the Olympics.',
    coverImageUrl:
      'https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=1000&q=80',
    categoryId: 'sports',
    categoryName: 'Sports',
    difficulty: 'medium',
    shareCode: 'QM-SPRT10',
    questions: [
      {
        text: 'How many players from one team are on the field at the same time in a standard soccer (football) match?',
        options: ['9', '10', '11', '12'],
        correctIndex: 2,
        explanation: 'Each soccer team fields 11 players at a time, including one goalkeeper.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which Grand Slam tennis tournament is played on grass courts?',
        options: ['Australian Open', 'French Open', 'Wimbledon', 'US Open'],
        correctIndex: 2,
        explanation: 'Wimbledon in London is the only Grand Slam event still played on traditional grass courts.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In basketball, how many players from each team are on the court during active play?',
        options: ['4', '5', '6', '7'],
        correctIndex: 1,
        explanation: 'Standard basketball is played 5-on-5 on the court.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which country won the 2022 FIFA Men’s World Cup in Qatar?',
        options: ['France', 'Brazil', 'Argentina', 'Croatia'],
        correctIndex: 2,
        explanation: 'Argentina defeated France on penalties after a 3–3 draw in the 2022 World Cup final.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'How many rings are on the official Olympic flag?',
        options: ['Four', 'Five', 'Six', 'Seven'],
        correctIndex: 1,
        explanation: 'The five interlocking rings represent the union of the five inhabited continents.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In cricket, how many runs are awarded when the ball crosses the boundary rope without bouncing?',
        options: ['Four', 'Five', 'Six', 'Eight'],
        correctIndex: 2,
        explanation: 'Hitting the ball cleanly over the boundary on the full scores six runs.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which athlete holds the men’s 100-meter sprint world record of 9.58 seconds?',
        options: ['Carl Lewis', 'Yohan Blake', 'Usain Bolt', 'Justin Gatlin'],
        correctIndex: 2,
        explanation: 'Jamaican sprinter Usain Bolt set the 9.58s 100m world record at the 2009 World Championships.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In golf, what is a score of one stroke under par on a hole called?',
        options: ['Eagle', 'Birdie', 'Bogey', 'Albatross'],
        correctIndex: 1,
        explanation: 'One stroke under par is a birdie; two under par is an eagle.',
        difficulty: 'medium',
        points: 10,
      },
      {
        text: 'Which city hosted the 2024 Summer Olympic Games?',
        options: ['Tokyo', 'Los Angeles', 'Paris', 'London'],
        correctIndex: 2,
        explanation: 'Paris hosted the Games of the XXXIII Olympiad in July–August 2024.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In bowling, what is it called when you knock down all ten pins with your first ball of a frame?',
        options: ['Spare', 'Split', 'Strike', 'Turkey'],
        correctIndex: 2,
        explanation: 'Knocking down all ten pins on the first delivery is a strike; three strikes in a row is a turkey.',
        difficulty: 'easy',
        points: 10,
      },
    ],
  },
  {
    slug: 'computers-technology',
    title: 'Computers & Technology',
    description:
      '10 essential multiple-choice questions on computer hardware, software, programming, networking, and tech history.',
    coverImageUrl:
      'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1000&q=80',
    categoryId: 'technology',
    categoryName: 'Computers & Technology',
    difficulty: 'medium',
    shareCode: 'QM-TECH10',
    questions: [
      {
        text: 'What does "CPU" stand for in computing?',
        options: [
          'Central Processing Unit',
          'Computer Personal Unit',
          'Core Program Utility',
          'Central Power Unit',
        ],
        correctIndex: 0,
        explanation: 'The Central Processing Unit (CPU) executes instructions that make up computer programs.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'How many bits are in one byte?',
        options: ['4', '8', '16', '32'],
        correctIndex: 1,
        explanation: 'One standard byte consists of 8 bits, representing 256 possible values.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which markup language is used to structure the content of web pages?',
        options: ['CSS', 'Python', 'HTML', 'SQL'],
        correctIndex: 2,
        explanation: 'HTML (HyperText Markup Language) defines headings, paragraphs, links, and media on web pages.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'What does "RAM" stand for?',
        options: [
          'Read Access Memory',
          'Random Access Memory',
          'Rapid Action Module',
          'Run Allocation Memory',
        ],
        correctIndex: 1,
        explanation: 'Random Access Memory (RAM) provides fast, volatile working memory for active apps and OS tasks.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which company developed the Android mobile operating system before acquiring it or launching it widely?',
        options: ['Apple', 'Microsoft', 'Google', 'Nokia'],
        correctIndex: 2,
        explanation: 'Google acquired Android Inc. in 2005 and released the Android OS commercially in 2008.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'In web addresses, what does the "S" in "HTTPS" indicate?',
        options: ['Static', 'Server', 'Secure', 'Speed'],
        correctIndex: 2,
        explanation: 'HTTPS (HyperText Transfer Protocol Secure) encrypts communication using TLS/SSL.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'Which keyboard shortcut is commonly used to copy selected text on Windows and Linux?',
        options: ['Ctrl + V', 'Ctrl + X', 'Ctrl + C', 'Ctrl + Z'],
        correctIndex: 2,
        explanation: 'Ctrl + C copies the selection, Ctrl + X cuts, Ctrl + V pastes, and Ctrl + Z undoes.',
        difficulty: 'easy',
        points: 10,
      },
      {
        text: 'What type of database stores data in tables made up of rows and columns and is queried with SQL?',
        options: ['Graph database', 'Relational database', 'Document store', 'Key-value cache'],
        correctIndex: 1,
        explanation: 'Relational databases (like PostgreSQL and MySQL) organize structured records into related tables.',
        difficulty: 'medium',
        points: 10,
      },
      {
        text: 'Who is widely recognized as the inventor of the World Wide Web in 1989?',
        options: ['Alan Turing', 'Tim Berners-Lee', 'Bill Gates', 'Steve Jobs'],
        correctIndex: 1,
        explanation: 'Sir Tim Berners-Lee invented the World Wide Web while working at CERN in 1989.',
        difficulty: 'medium',
        points: 10,
      },
      {
        text: 'Which binary number represents the decimal number 5?',
        options: ['0100', '0101', '0110', '1001'],
        correctIndex: 1,
        explanation: 'In binary, 0101 equals (0×8) + (1×4) + (0×2) + (1×1) = 5.',
        difficulty: 'medium',
        points: 10,
      },
    ],
  },
];
