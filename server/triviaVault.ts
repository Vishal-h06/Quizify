export interface SeedCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  order: number;
}

export interface VaultQuestion {
  id: string;
  categoryId: string;
  text: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  imageUrl: string;
}

export const DEFAULT_CATEGORIES: SeedCategory[] = [
  { id: 'arts-literature', name: 'Arts & Literature', slug: 'arts-literature', description: 'Classic novels, painting, sculpture, poetry, and theatre.', icon: 'BookOpen', color: '#F472B6', order: 1 },
  { id: 'film-tv', name: 'Film & TV', slug: 'film-tv', description: 'Cinema legends, directors, television series, and screen awards.', icon: 'Clapperboard', color: '#A78BFA', order: 2 },
  { id: 'food-drink', name: 'Food & Drink', slug: 'food-drink', description: 'World cuisines, culinary craft, spices, coffee, and pastries.', icon: 'UtensilsCrossed', color: '#FB923C', order: 3 },
  { id: 'science', name: 'Science', slug: 'science', description: 'Physics, biology, chemistry, astronomy, and discoveries.', icon: 'Atom', color: '#34D399', order: 4 },
  { id: 'history', name: 'History', slug: 'history', description: 'Ancient civilizations, turning points, explorers, and leaders.', icon: 'Landmark', color: '#FBBF24', order: 5 },
  { id: 'sports', name: 'Sports', slug: 'sports', description: 'Olympics, football, tennis, basketball, and world records.', icon: 'Trophy', color: '#60A5FA', order: 6 },
  { id: 'technology', name: 'Technology', slug: 'technology', description: 'Computing pioneers, software, gadgets, and modern engineering.', icon: 'Cpu', color: '#38BDF8', order: 7 },
  { id: 'geography', name: 'Geography', slug: 'geography', description: 'Capitals, rivers, mountains, flags, and natural wonders.', icon: 'Globe2', color: '#4ADE80', order: 8 },
];

export const TRIVIA_VAULT: VaultQuestion[] = [
  // ARTS & LITERATURE (10)
  {
    id: 'qm-arts-01', categoryId: 'arts-literature', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which Dutch Post-Impressionist artist painted "The Starry Night" in 1889?',
    options: ['Claude Monet', 'Vincent van Gogh', 'Paul Cézanne', 'Johannes Vermeer'],
    correctIndex: 1,
    explanation: 'Vincent van Gogh painted The Starry Night from his room window in Saint-Rémy-de-Provence in June 1889.'
  },
  {
    id: 'qm-arts-02', categoryId: 'arts-literature', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Who wrote the dystopian novel "1984"?',
    options: ['Aldous Huxley', 'Ray Bradbury', 'George Orwell', 'H. G. Wells'],
    correctIndex: 2,
    explanation: 'George Orwell published 1984 in 1949, introducing terms such as Big Brother and Thoughtcrime.'
  },
  {
    id: 'qm-arts-03', categoryId: 'arts-literature', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'In Greek mythology, how many Muses inspired the arts and sciences?',
    options: ['Seven', 'Nine', 'Twelve', 'Five'],
    correctIndex: 1,
    explanation: 'There are nine Muses in Greek mythology, daughters of Zeus and Mnemosyne.'
  },
  {
    id: 'qm-arts-04', categoryId: 'arts-literature', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which Japanese art form uses lacquer dusted with gold to repair broken pottery?',
    options: ['Ikebana', 'Origami', 'Kintsugi', 'Ukiyo-e'],
    correctIndex: 2,
    explanation: 'Kintsugi ("golden joinery") celebrates breakage and repair as part of an object’s history.'
  },
  {
    id: 'qm-arts-05', categoryId: 'arts-literature', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What is the opening line of Herman Melville’s novel "Moby-Dick"?',
    options: ['It was the best of times.', 'Call me Ishmael.', 'Happy families are all alike.', 'All this happened, more or less.'],
    correctIndex: 1,
    explanation: 'Ishmael narrates the voyage of the whaling ship Pequod led by Captain Ahab.'
  },
  {
    id: 'qm-arts-06', categoryId: 'arts-literature', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which architect designed Barcelona’s unfinished basilica, the Sagrada Família?',
    options: ['Antoni Gaudí', 'Santiago Calatrava', 'Frank Gehry', 'Renzo Piano'],
    correctIndex: 0,
    explanation: 'Antoni Gaudí took over the Sagrada Família project in 1883 and devoted his final years to it.'
  },
  {
    id: 'qm-arts-07', categoryId: 'arts-literature', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which novel by Gabriel García Márquez chronicles seven generations of the Buendía family?',
    options: ['Love in the Time of Cholera', 'Pedro Páramo', 'One Hundred Years of Solitude', 'The House of the Spirits'],
    correctIndex: 2,
    explanation: 'Published in 1967, One Hundred Years of Solitude is a landmark work of magical realism set in Macondo.'
  },
  {
    id: 'qm-arts-08', categoryId: 'arts-literature', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Who sculpted the marble statue of "David" displayed in Florence’s Galleria dell’Accademia?',
    options: ['Donatello', 'Gian Lorenzo Bernini', 'Michelangelo', 'Auguste Rodin'],
    correctIndex: 2,
    explanation: 'Michelangelo carved the 17-foot marble statue of David between 1501 and 1504.'
  },
  {
    id: 'qm-arts-09', categoryId: 'arts-literature', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'How many lines make up a traditional Shakespearean sonnet?',
    options: ['12', '14', '16', '10'],
    correctIndex: 1,
    explanation: 'A Shakespearean sonnet has 14 lines arranged in three quatrains and a final rhyming couplet.'
  },
  {
    id: 'qm-arts-10', categoryId: 'arts-literature', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which author created the detective Hercule Poirot?',
    options: ['Arthur Conan Doyle', 'Agatha Christie', 'Dorothy L. Sayers', 'Raymond Chandler'],
    correctIndex: 1,
    explanation: 'Agatha Christie introduced Belgian detective Hercule Poirot in The Mysterious Affair at Styles (1920).'
  },

  // FILM & TV (10)
  {
    id: 'qm-film-01', categoryId: 'film-tv', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which Studio Ghibli animated film won the Academy Award for Best Animated Feature in 2003?',
    options: ['My Neighbor Totoro', 'Princess Mononoke', 'Spirited Away', 'Howl’s Moving Castle'],
    correctIndex: 2,
    explanation: 'Hayao Miyazaki’s Spirited Away won Best Animated Feature at the 75th Academy Awards.'
  },
  {
    id: 'qm-film-02', categoryId: 'film-tv', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Who directed the sci-fi thriller "Inception" and the epic "Oppenheimer"?',
    options: ['Denis Villeneuve', 'Christopher Nolan', 'Ridley Scott', 'David Fincher'],
    correctIndex: 1,
    explanation: 'Christopher Nolan directed both Inception (2010) and Best Picture winner Oppenheimer (2023).'
  },
  {
    id: 'qm-film-03', categoryId: 'film-tv', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which 2019 South Korean film became the first non-English language movie to win Best Picture at the Oscars?',
    options: ['Oldboy', 'Minari', 'Parasite', 'Burning'],
    correctIndex: 2,
    explanation: 'Bong Joon-ho’s Parasite won four Oscars including Best Picture and Best Director.'
  },
  {
    id: 'qm-film-04', categoryId: 'film-tv', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In "The Lord of the Rings", what is the name of the inn where the hobbits meet Strider?',
    options: ['The Green Dragon', 'The Prancing Pony', 'The Leaky Cauldron', 'The Golden Perch'],
    correctIndex: 1,
    explanation: 'Frodo and his companions meet Aragorn (Strider) at The Prancing Pony in Bree.'
  },
  {
    id: 'qm-film-05', categoryId: 'film-tv', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'What is the fictional town where the Netflix series "Stranger Things" is set?',
    options: ['Derry', 'Hawkins', 'Riverdale', 'Twin Peaks'],
    correctIndex: 1,
    explanation: 'Stranger Things takes place in the 1980s in the fictional town of Hawkins, Indiana.'
  },
  {
    id: 'qm-film-06', categoryId: 'film-tv', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which composer wrote the iconic film scores for "Star Wars", "Jaws", and "Jurassic Park"?',
    options: ['Hans Zimmer', 'Ennio Morricone', 'John Williams', 'Howard Shore'],
    correctIndex: 2,
    explanation: 'John Williams has received over 50 Academy Award nominations for his legendary film scores.'
  },
  {
    id: 'qm-film-07', categoryId: 'film-tv', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What was the very first full-length computer-animated feature film released in theaters?',
    options: ['A Bug’s Life', 'Shrek', 'Toy Story', 'Antz'],
    correctIndex: 2,
    explanation: 'Pixar’s Toy Story premiered in November 1995 as the first entirely computer-animated feature.'
  },
  {
    id: 'qm-film-08', categoryId: 'film-tv', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'In "Breaking Bad", what is the street alias used by chemistry teacher Walter White?',
    options: ['Gus', 'Heisenberg', 'Saul', 'Badger'],
    correctIndex: 1,
    explanation: 'Walter White adopts the name Heisenberg in tribute to theoretical physicist Werner Heisenberg.'
  },
  {
    id: 'qm-film-09', categoryId: 'film-tv', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which 1941 Orson Welles masterpiece opens with the mysterious word "Rosebud"?',
    options: ['Casablanca', 'Citizen Kane', 'The Third Man', 'Sunset Boulevard'],
    correctIndex: 1,
    explanation: 'Citizen Kane centers on journalists investigating the dying word of newspaper tycoon Charles Foster Kane.'
  },
  {
    id: 'qm-film-10', categoryId: 'film-tv', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What fictional metal makes up Captain America’s shield in the Marvel Cinematic Universe?',
    options: ['Adamantium', 'Vibranium', 'Mithril', 'Kryptonite'],
    correctIndex: 1,
    explanation: 'Captain America’s circular shield is forged from Wakandan Vibranium, which absorbs kinetic energy.'
  },

  // FOOD & DRINK (10)
  {
    id: 'qm-food-01', categoryId: 'food-drink', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which spice is harvested from the crimson stigmas of the Crocus sativus flower and is the world’s most expensive by weight?',
    options: ['Cardamom', 'Vanilla', 'Saffron', 'Turmeric'],
    correctIndex: 2,
    explanation: 'Each saffron crocus produces only three delicate stigmas, all harvested by hand.'
  },
  {
    id: 'qm-food-02', categoryId: 'food-drink', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Traditional Italian pesto alla Genovese is made primarily with pine nuts, garlic, olive oil, Parmigiano, and which herb?',
    options: ['Oregano', 'Basil', 'Parsley', 'Tarragon'],
    correctIndex: 1,
    explanation: 'Fresh sweet Genovese basil gives classic pesto its vibrant green color and sweet aroma.'
  },
  {
    id: 'qm-food-03', categoryId: 'food-drink', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'What is the main fermented ingredient used to make Japanese miso paste?',
    options: ['Chickpeas', 'Soybeans', 'Black beans', 'Lentils'],
    correctIndex: 1,
    explanation: 'Miso is traditionally produced by fermenting soybeans with salt and koji mold (Aspergillus oryzae).'
  },
  {
    id: 'qm-food-04', categoryId: 'food-drink', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which Italian dessert’s name literally translates to "pick me up"?',
    options: ['Panna Cotta', 'Cannoli', 'Tiramisu', 'Affogato'],
    correctIndex: 2,
    explanation: 'Tiramisu combines espresso-soaked ladyfingers and mascarpone cream, giving it its "pick me up" name.'
  },
  {
    id: 'qm-food-05', categoryId: 'food-drink', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which country is the birthplace of the flatbread dish "injera", traditionally made from teff flour?',
    options: ['Morocco', 'Ethiopia', 'Lebanon', 'Peru'],
    correctIndex: 1,
    explanation: 'Injera is a tangy, spongy sourdough flatbread central to Ethiopian and Eritrean dining.'
  },
  {
    id: 'qm-food-06', categoryId: 'food-drink', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'In coffee brewing, what distinguishes a "cortado" from a standard espresso?',
    options: ['Espresso diluted with hot water', 'Equal parts espresso and warm steamed milk', 'Espresso topped with cold foam', 'Espresso brewed with cinnamon'],
    correctIndex: 1,
    explanation: 'Originating in Spain, a cortado balances espresso with an equal portion of warm milk to cut acidity.'
  },
  {
    id: 'qm-food-07', categoryId: 'food-drink', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which chemical reaction between amino acids and reducing sugars gives seared steak and toasted bread their rich brown crust?',
    options: ['Fermentation', 'Emulsification', 'Maillard reaction', 'Pasteurization'],
    correctIndex: 2,
    explanation: 'Described by Louis-Camille Maillard in 1912, the Maillard reaction creates hundreds of savory flavor compounds.'
  },
  {
    id: 'qm-food-08', categoryId: 'food-drink', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which cheese is traditionally used to make authentic Greek spanakopita?',
    options: ['Halloumi', 'Feta', 'Ricotta', 'Gouda'],
    correctIndex: 1,
    explanation: 'Brined sheep-and-goat-milk feta gives spanakopita its signature tangy contrast to spinach and phyllo.'
  },
  {
    id: 'qm-food-09', categoryId: 'food-drink', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'What scale is used to measure the spiciness (capsaicin concentration) of chili peppers?',
    options: ['Mohs scale', 'Scoville scale', 'Richter scale', 'Brix scale'],
    correctIndex: 1,
    explanation: 'Pharmacist Wilbur Scoville devised the Scoville organoleptic test in 1912.'
  },
  {
    id: 'qm-food-10', categoryId: 'food-drink', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which French mother sauce is prepared by thickening milk with a white roux?',
    options: ['Hollandaise', 'Velouté', 'Béchamel', 'Espagnole'],
    correctIndex: 2,
    explanation: 'Béchamel is made by whisking warm milk into a butter-and-flour white roux, often scented with nutmeg.'
  },

  // SCIENCE (10)
  {
    id: 'qm-sci-01', categoryId: 'science', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which planet in our solar system rotates on its side at an axial tilt of about 98 degrees?',
    options: ['Neptune', 'Saturn', 'Uranus', 'Mars'],
    correctIndex: 2,
    explanation: 'Uranus has an extreme 98-degree axial tilt, causing decades-long polar summers and winters.'
  },
  {
    id: 'qm-sci-02', categoryId: 'science', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What is the chemical symbol for gold on the periodic table?',
    options: ['Gd', 'Ag', 'Au', 'Go'],
    correctIndex: 2,
    explanation: 'Au comes from the Latin word for gold, "aurum".'
  },
  {
    id: 'qm-sci-03', categoryId: 'science', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which organelle is responsible for generating most of a eukaryotic cell’s ATP energy?',
    options: ['Ribosome', 'Golgi apparatus', 'Mitochondrion', 'Lysosome'],
    correctIndex: 2,
    explanation: 'Mitochondria produce adenosine triphosphate (ATP) through cellular respiration.'
  },
  {
    id: 'qm-sci-04', categoryId: 'science', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Roughly what percentage of Earth’s atmosphere is composed of nitrogen?',
    options: ['21%', '50%', '78%', '92%'],
    correctIndex: 2,
    explanation: 'Dry air on Earth is about 78% nitrogen, 21% oxygen, and 1% argon and trace gases.'
  },
  {
    id: 'qm-sci-05', categoryId: 'science', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'What is the hardest naturally occurring mineral on the Mohs scale?',
    options: ['Quartz', 'Corundum', 'Topaz', 'Diamond'],
    correctIndex: 3,
    explanation: 'Diamond ranks 10 on the Mohs hardness scale due to its rigid tetrahedral carbon crystal lattice.'
  },
  {
    id: 'qm-sci-06', categoryId: 'science', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Approximately how long does sunlight take to travel from the Sun to Earth?',
    options: ['8 seconds', '8 minutes 20 seconds', '45 minutes', '2 hours'],
    correctIndex: 1,
    explanation: 'At 299,792 km/s, light covers the ~150 million km distance from the Sun to Earth in roughly 8 minutes 20 seconds.'
  },
  {
    id: 'qm-sci-07', categoryId: 'science', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which scientist won Nobel Prizes in two different scientific fields: Physics and Chemistry?',
    options: ['Albert Einstein', 'Marie Curie', 'Linus Pauling', 'Richard Feynman'],
    correctIndex: 1,
    explanation: 'Marie Curie won the 1903 Nobel Prize in Physics and the 1911 Nobel Prize in Chemistry.'
  },
  {
    id: 'qm-sci-08', categoryId: 'science', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'How many hearts does an octopus have?',
    options: ['One', 'Two', 'Three', 'Four'],
    correctIndex: 2,
    explanation: 'An octopus has two branchial hearts to pump blood through its gills and one systemic heart for its body.'
  },
  {
    id: 'qm-sci-09', categoryId: 'science', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What phenomenon causes the pitch of an ambulance siren to sound higher as it approaches and lower as it moves away?',
    options: ['Photoelectric effect', 'Coriolis effect', 'Doppler effect', 'Venturi effect'],
    correctIndex: 2,
    explanation: 'The Doppler effect compresses sound waves ahead of a moving source and stretches them behind it.'
  },
  {
    id: 'qm-sci-10', categoryId: 'science', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'At standard sea-level atmospheric pressure, at what Celsius temperature does pure water boil?',
    options: ['90°C', '100°C', '110°C', '212°C'],
    correctIndex: 1,
    explanation: 'Pure water boils at 100°C (212°F) at 1 atmosphere of pressure.'
  },

  // HISTORY (10)
  {
    id: 'qm-hist-01', categoryId: 'history', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In what year did Apollo 11 land the first humans on the Moon?',
    options: ['1965', '1969', '1972', '1961'],
    correctIndex: 1,
    explanation: 'Neil Armstrong and Buzz Aldrin landed the lunar module Eagle on July 20, 1969.'
  },
  {
    id: 'qm-hist-02', categoryId: 'history', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which ancient wonder was located in the Egyptian city of Alexandria?',
    options: ['Hanging Gardens', 'Colossus of Rhodes', 'The Great Lighthouse', 'Temple of Artemis'],
    correctIndex: 2,
    explanation: 'The Pharos (Lighthouse) of Alexandria guided sailors into the harbor for centuries.'
  },
  {
    id: 'qm-hist-03', categoryId: 'history', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Who invented the movable-type printing press in Europe around 1440?',
    options: ['Leonardo da Vinci', 'Johannes Gutenberg', 'Galileo Galilei', 'Isaac Newton'],
    correctIndex: 1,
    explanation: 'Johannes Gutenberg’s press in Mainz revolutionized the spread of books and literacy across Europe.'
  },
  {
    id: 'qm-hist-04', categoryId: 'history', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'The Rosetta Stone helped scholars decipher which ancient writing system?',
    options: ['Linear B', 'Cuneiform', 'Egyptian hieroglyphs', 'Runes'],
    correctIndex: 2,
    explanation: 'Jean-François Champollion used the trilingual Rosetta Stone to crack Egyptian hieroglyphs in 1822.'
  },
  {
    id: 'qm-hist-05', categoryId: 'history', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which famous trade network connected East Asia with the Mediterranean world for over 1,500 years?',
    options: ['The Amber Trail', 'The Silk Road', 'The Spice Strait', 'The Royal Road'],
    correctIndex: 1,
    explanation: 'The Silk Road facilitated trade in silk, paper, spices, ideas, and technologies across Eurasia.'
  },
  {
    id: 'qm-hist-06', categoryId: 'history', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which Incan citadel high in the Andes Mountains was built in the 15th century under Emperor Pachacuti?',
    options: ['Chichen Itza', 'Tikal', 'Machu Picchu', 'Teotihuacan'],
    correctIndex: 2,
    explanation: 'Machu Picchu sits at 2,430 meters in Peru’s Sacred Valley and was built with mortarless dry-stone walls.'
  },
  {
    id: 'qm-hist-07', categoryId: 'history', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What historic charter limiting royal power was sealed by King John of England in 1215?',
    options: ['Treaty of Westphalia', 'Magna Carta', 'Edict of Nantes', 'Peace of Augsburg'],
    correctIndex: 1,
    explanation: 'Sealed at Runnymede in 1215, Magna Carta established the principle that even the monarch is subject to law.'
  },
  {
    id: 'qm-hist-08', categoryId: 'history', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which ancient city was buried by the eruption of Mount Vesuvius in 79 CE?',
    options: ['Carthage', 'Pompeii', 'Sparta', 'Troy'],
    correctIndex: 1,
    explanation: 'Volcanic ash and pumice from Vesuvius preserved Pompeii and nearby Herculaneum in remarkable detail.'
  },
  {
    id: 'qm-hist-09', categoryId: 'history', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Who was the first woman to fly solo nonstop across the Atlantic Ocean in 1932?',
    options: ['Bessie Coleman', 'Amelia Earhart', 'Harriet Quimby', 'Valentina Tereshkova'],
    correctIndex: 1,
    explanation: 'Amelia Earhart flew from Harbour Grace, Newfoundland to Northern Ireland in just under 15 hours.'
  },
  {
    id: 'qm-hist-10', categoryId: 'history', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In which city did the Berlin Wall fall in November 1989?',
    options: ['Vienna', 'Prague', 'Berlin', 'Warsaw'],
    correctIndex: 2,
    explanation: 'The fall of the Berlin Wall on November 9, 1989 paved the way for German reunification.'
  },

  // SPORTS (10)
  {
    id: 'qm-sport-01', categoryId: 'sports', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'How many interlocking rings appear on the Olympic flag?',
    options: ['Four', 'Five', 'Six', 'Seven'],
    correctIndex: 1,
    explanation: 'The five blue, yellow, black, green, and red rings represent the union of the five inhabited continents.'
  },
  {
    id: 'qm-sport-02', categoryId: 'sports', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which country has won the most FIFA Men’s World Cup titles?',
    options: ['Germany', 'Argentina', 'Italy', 'Brazil'],
    correctIndex: 3,
    explanation: 'Brazil has won five FIFA World Cups: 1958, 1962, 1970, 1994, and 2002.'
  },
  {
    id: 'qm-sport-03', categoryId: 'sports', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'On which court surface is the French Open (Roland-Garros) Grand Slam tennis tournament played?',
    options: ['Grass', 'Hard acrylic', 'Red clay', 'Indoor carpet'],
    correctIndex: 2,
    explanation: 'Roland-Garros is the premier red clay tournament, slowing the ball bounce for longer rallies.'
  },
  {
    id: 'qm-sport-04', categoryId: 'sports', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In basketball, how many points is a shot made from beyond the arc worth?',
    options: ['One', 'Two', 'Three', 'Four'],
    correctIndex: 2,
    explanation: 'A field goal successfully attempted from outside the three-point arc scores three points.'
  },
  {
    id: 'qm-sport-05', categoryId: 'sports', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'What is the official distance of a modern marathon race?',
    options: ['21.1 km', '40.0 km', '42.195 km', '50.0 km'],
    correctIndex: 2,
    explanation: 'The 42.195 km (26 miles 385 yards) distance was standardized after the 1908 London Olympics.'
  },
  {
    id: 'qm-sport-06', categoryId: 'sports', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which Jamaican sprinter holds the 100m world record of 9.58 seconds?',
    options: ['Yohan Blake', 'Asafa Powell', 'Usain Bolt', 'Carl Lewis'],
    correctIndex: 2,
    explanation: 'Usain Bolt ran 9.58 seconds at the 2009 World Championships in Berlin.'
  },
  {
    id: 'qm-sport-07', categoryId: 'sports', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'In cricket, how many legal deliveries make up one standard over?',
    options: ['Four', 'Five', 'Six', 'Eight'],
    correctIndex: 2,
    explanation: 'A standard over in modern cricket consists of six legal balls bowled from one end of the pitch.'
  },
  {
    id: 'qm-sport-08', categoryId: 'sports', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which color jersey is worn by the overall time leader of the Tour de France?',
    options: ['Green', 'Polka dot', 'Yellow', 'White'],
    correctIndex: 2,
    explanation: 'The maillot jaune (yellow jersey) honors the race’s general classification leader.'
  },
  {
    id: 'qm-sport-09', categoryId: 'sports', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In golf, what term describes completing a hole in one stroke under par?',
    options: ['Eagle', 'Birdie', 'Bogey', 'Albatross'],
    correctIndex: 1,
    explanation: 'One under par is a birdie, two under is an eagle, and one over par is a bogey.'
  },
  {
    id: 'qm-sport-10', categoryId: 'sports', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which sport uses the scoring term "love" to mean zero?',
    options: ['Badminton', 'Tennis', 'Fencing', 'Polo'],
    correctIndex: 1,
    explanation: 'Tennis uses "love" for zero, widely linked to the French word "l’œuf" (the egg, shaped like 0).'
  },

  // TECHNOLOGY (10)
  {
    id: 'qm-tech-01', categoryId: 'technology', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What does the acronym "HTTP" stand for on the World Wide Web?',
    options: ['HyperText Transfer Protocol', 'High Transmission Text Process', 'Hyperlink Terminal Transport Path', 'Host Transfer Tracking Protocol'],
    correctIndex: 0,
    explanation: 'HTTP (HyperText Transfer Protocol) is the foundational application protocol for data communication on the web.'
  },
  {
    id: 'qm-tech-02', categoryId: 'technology', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Who is credited with inventing the World Wide Web in 1989 while working at CERN?',
    options: ['Vint Cerf', 'Tim Berners-Lee', 'Linus Torvalds', 'Alan Turing'],
    correctIndex: 1,
    explanation: 'Sir Tim Berners-Lee proposed the World Wide Web and built the first browser and web server at CERN.'
  },
  {
    id: 'qm-tech-03', categoryId: 'technology', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'How many bits make up one standard byte in modern computing?',
    options: ['4', '8', '16', '32'],
    correctIndex: 1,
    explanation: 'One byte contains 8 bits, capable of representing 256 distinct values (0–255).'
  },
  {
    id: 'qm-tech-04', categoryId: 'technology', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which mathematician is widely regarded as the first computer programmer for her notes on Babbage’s Analytical Engine?',
    options: ['Grace Hopper', 'Ada Lovelace', 'Katherine Johnson', 'Margaret Hamilton'],
    correctIndex: 1,
    explanation: 'Ada Lovelace published an algorithm for computing Bernoulli numbers in 1843.'
  },
  {
    id: 'qm-tech-05', categoryId: 'technology', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What open-source operating system kernel did Linus Torvalds first release in 1991?',
    options: ['FreeBSD', 'Solaris', 'Linux', 'Darwin'],
    correctIndex: 2,
    explanation: 'Linus Torvalds announced the Linux kernel as a hobby project in August 1991.'
  },
  {
    id: 'qm-tech-06', categoryId: 'technology', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'In version control, which command creates a local copy of a remote Git repository?',
    options: ['git fork', 'git clone', 'git mirror', 'git pull-init'],
    correctIndex: 1,
    explanation: 'git clone downloads the repository, commit history, and default branch to your local machine.'
  },
  {
    id: 'qm-tech-07', categoryId: 'technology', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What observation predicts that the number of transistors on a microchip doubles roughly every two years?',
    options: ['Amdahl’s Law', 'Metcalfe’s Law', 'Moore’s Law', 'Conway’s Law'],
    correctIndex: 2,
    explanation: 'Intel co-founder Gordon Moore first made this observation in 1965.'
  },
  {
    id: 'qm-tech-08', categoryId: 'technology', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which wireless technology is named after a 10th-century Danish king who united Denmark and Norway?',
    options: ['Wi-Fi', 'Zigbee', 'Bluetooth', 'NFC'],
    correctIndex: 2,
    explanation: 'Bluetooth is named after King Harald "Bluetooth" Gormsson, symbolizing uniting devices over short-range radio.'
  },
  {
    id: 'qm-tech-09', categoryId: 'technology', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'In web design, what does "CSS" stand for?',
    options: ['Creative Style Syntax', 'Cascading Style Sheets', 'Central Styling System', 'Computed Sheet Styles'],
    correctIndex: 1,
    explanation: 'Cascading Style Sheets describe the visual layout, typography, colors, and responsive behavior of HTML.'
  },
  {
    id: 'qm-tech-10', categoryId: 'technology', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What HTTP status code means "Too Many Requests" (rate limit exceeded)?',
    options: ['403', '418', '429', '503'],
    correctIndex: 2,
    explanation: 'HTTP 429 indicates the client has sent too many requests in a given amount of time.'
  },

  // GEOGRAPHY (10)
  {
    id: 'qm-geo-01', categoryId: 'geography', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'What is the capital city of Australia?',
    options: ['Sydney', 'Melbourne', 'Canberra', 'Brisbane'],
    correctIndex: 2,
    explanation: 'Canberra was purpose-built in 1913 as a compromise capital between rivals Sydney and Melbourne.'
  },
  {
    id: 'qm-geo-02', categoryId: 'geography', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Which ocean is the largest and deepest on Earth?',
    options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean', 'Southern Ocean'],
    correctIndex: 2,
    explanation: 'The Pacific Ocean covers about one-third of Earth’s surface and contains the Mariana Trench.'
  },
  {
    id: 'qm-geo-03', categoryId: 'geography', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which river flows through Cairo before emptying into the Mediterranean Sea?',
    options: ['Tigris', 'Nile', 'Congo', 'Zambezi'],
    correctIndex: 1,
    explanation: 'The Nile flows northward through northeastern Africa and forms a fertile delta north of Cairo.'
  },
  {
    id: 'qm-geo-04', categoryId: 'geography', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which country has the longest coastline in the world?',
    options: ['Russia', 'Indonesia', 'Canada', 'Australia'],
    correctIndex: 2,
    explanation: 'Thanks to its vast Arctic archipelago and fjords, Canada’s coastline exceeds 202,000 kilometers.'
  },
  {
    id: 'qm-geo-05', categoryId: 'geography', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Mount Kilimanjaro, Africa’s highest peak, is located in which country?',
    options: ['Kenya', 'Tanzania', 'Uganda', 'Ethiopia'],
    correctIndex: 1,
    explanation: 'Mount Kilimanjaro rises 5,895 meters in northeastern Tanzania near the Kenyan border.'
  },
  {
    id: 'qm-geo-06', categoryId: 'geography', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'Which mountain range forms a natural border between France and Spain?',
    options: ['Alps', 'Pyrenees', 'Apennines', 'Carpathians'],
    correctIndex: 1,
    explanation: 'The Pyrenees stretch roughly 490 km from the Bay of Biscay to the Mediterranean Sea.'
  },
  {
    id: 'qm-geo-07', categoryId: 'geography', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'What is the only country in the world whose flag is not rectangular or square?',
    options: ['Switzerland', 'Vatican City', 'Nepal', 'Bhutan'],
    correctIndex: 2,
    explanation: 'Nepal’s distinctive crimson flag is formed by two stacked triangular pennants.'
  },
  {
    id: 'qm-geo-08', categoryId: 'geography', difficulty: 'medium', points: 150, imageUrl: '',
    text: 'The Atacama Desert, one of the driest places on Earth, lies mostly in which South American country?',
    options: ['Peru', 'Chile', 'Bolivia', 'Argentina'],
    correctIndex: 1,
    explanation: 'Northern Chile’s Atacama Desert sits in the rain shadow of the Andes and has crystal-clear skies for astronomy.'
  },
  {
    id: 'qm-geo-09', categoryId: 'geography', difficulty: 'hard', points: 200, imageUrl: '',
    text: 'Which strait separates Europe from Africa at its narrowest point of roughly 14 kilometers?',
    options: ['Strait of Hormuz', 'Strait of Malacca', 'Strait of Gibraltar', 'Bosphorus Strait'],
    correctIndex: 2,
    explanation: 'The Strait of Gibraltar connects the Atlantic Ocean to the Mediterranean Sea between Spain and Morocco.'
  },
  {
    id: 'qm-geo-10', categoryId: 'geography', difficulty: 'easy', points: 100, imageUrl: '',
    text: 'Reykjavík is the northernmost capital of a sovereign state. Which country is it in?',
    options: ['Norway', 'Finland', 'Iceland', 'Greenland'],
    correctIndex: 2,
    explanation: 'Reykjavík sits at 64°08′N on Iceland’s southwestern coast.'
  },
];
