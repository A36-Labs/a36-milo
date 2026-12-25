// Keep recurring dates and year-specific dates separate. Dates below describe
// the stated observance or milestone; regional traditions may use other dates.
const fixed = (id, date, priority, greeting, why, builder) =>
  ({ id, type: "fixed", date, priority, lines: [greeting, why, builder] });
const yearly = (id, dates, priority, greeting, why, builder) =>
  ({ id, type: "yearly", dates, priority, lines: [greeting, why, builder] });
const anniversary = (id, name, founded, fact, builder) =>
  ({ id, type: "anniversary", founded, priority: 10,
    lines: [`${name} anniversary · ${founded}`, fact, builder] });
const pending = (id, type, todo) => ({ id, type, enabled: false, todo });

export const calendarEntries = [
  fixed("new-year", "01-01", 100, "Happy New Year!", "Here’s to a fresh calendar and a clean slate", "What do you want to make more time for this year?"),
  fixed("christmas", "12-25", 100, "Merry Christmas everyone 🎄", "A day for getting together and giving a little", "hope you get good food, good people and a proper break today"),
  fixed("womens-day", "03-08", 80, "Happy International Women’s Day", "Today’s about celebrating women’s work and pushing for equal rights", "Give a shoutout to a woman whose work helped yours"),
  fixed("pi-day", "03-14", 60, "Happy Pi Day", "March 14 looks like 3.14, the start of π", "Got a fun thing you made with math? Drop it here"),
  fixed("health-day", "04-07", 65, "It’s World Health Day", "It marks the day the WHO was founded and puts public health in focus", "Hope you get a proper break today"),
  fixed("creativity-day", "04-21", 65, "Happy World Creativity and Innovation Day", "Today’s about using fresh ideas to solve problems we share", "Try sketching an idea before opening your editor"),
  fixed("earth-day", "04-22", 80, "Happy Earth Day", "It’s a day to look after the places we call home", "What could you make easier to repair?"),
  fixed("book-day", "04-23", 65, "Happy World Book and Copyright Day", "UNESCO set aside today for readers and the people who make books", "What’s one book that changed how you work?"),
  fixed("museum-day", "05-18", 65, "Happy International Museum Day", "Museums keep our stories safe and give us a way to share them", "Leave a note on how your project got here"),
  fixed("environment-day", "06-05", 75, "It’s World Environment Day", "Today’s a reminder to do something about the problems facing our planet", "What could you build with fewer resources?"),
  fixed("oceans-day", "06-08", 65, "Happy World Oceans Day", "Today’s about the ocean and the people who depend on it", "Know a cool ocean science project? Share it here"),
  fixed("indigenous-peoples-day", "08-09", 75, "It’s the International Day of the World’s Indigenous Peoples", "Today recognizes Indigenous rights, cultures and knowledge", "Listen to Indigenous creators and credit their work on their terms"),
  fixed("youth-day", "08-12", 65, "Happy International Youth Day", "Today puts young people’s work and concerns front and center", "Give a first-time contributor something small to lead"),
  fixed("literacy-day", "09-08", 65, "It’s International Literacy Day", "Reading and writing help us learn and have a say", "Pick one set of docs you could make easier to read"),
  fixed("engineers-day-india", "09-15", 70, "Happy Engineers’ Day, India", "Today marks engineer M. Visvesvaraya’s birthday", "Shoutout to the folks who quietly keep things running"),
  fixed("peace-day", "09-21", 75, "It’s the International Day of Peace", "Today calls for peace and nonviolence", "If a conversation gets heated, give it a minute"),
  fixed("access-to-information-day", "09-28", 65, "It’s the International Day for Universal Access to Information", "Everyone has the right to look for and receive information", "Make one project decision easier for others to find"),
  fixed("teachers-day", "10-05", 65, "Happy World Teachers’ Day!", "Today’s for the people who help us learn", "Send a quick thank-you to someone who taught you something"),
  fixed("mental-health-day", "10-10", 75, "Take care this World Mental Health Day", "It’s a day to talk about mental health and make support easier to get", "It’s okay to close the laptop for a bit"),
  fixed("day-of-the-girl", "10-11", 70, "It’s the International Day of the Girl", "Today puts girls’ rights and the barriers they face in focus", "Think about who feels welcome in the places you learn"),
  fixed("un-day", "10-24", 65, "It’s United Nations Day", "The UN Charter took effect on this day", "What helped your team work across borders?"),
  fixed("science-day", "11-10", 65, "Happy World Science Day for Peace and Development", "Today’s about how science can help people", "What’s something you saw that changed your mind?"),
  fixed("volunteer-day", "12-05", 65, "Happy International Volunteer Day", "Today’s for the folks who give their time to help others", "Thank someone who made your community easier to join"),
  fixed("human-rights-day", "12-10", 80, "It’s Human Rights Day", "Today marks the adoption of the Universal Declaration of Human Rights", "Who can use the tools you’re building?"),
  fixed("education-day", "01-24", 65, "Happy International Day of Education", "Learning is a right we all have a part in protecting", "Share something you wish you’d learned sooner"),

  yearly("lunar-new-year", ["2026-02-17", "2027-02-06"], 100, "Happy Lunar New Year to everyone celebrating", "Families and communities welcome the new year in their own ways", "Hope you get time with your people"),
  yearly("holi", ["2026-03-04", "2027-03-22"], 100, "Happy Holi to everyone celebrating", "It’s a spring festival with color and time together", "Hope you get outside and have some fun today"),
  yearly("diwali", ["2026-11-08", "2027-10-29"], 100, "Happy Diwali to everyone celebrating 🪔", "The festival of lights celebrates light winning over darkness", "However you mark it, hope you get time with your people"),
  yearly("hanukkah", ["2026-12-04", "2027-12-24"], 95, "Happy Hanukkah to everyone celebrating", "The Jewish Festival of Lights starts tonight and lasts eight nights", "Hope you get some time with the people you love"),
  yearly("us-thanksgiving", ["2026-11-26", "2027-11-25"], 75, "Thinking of everyone marking Thanksgiving in the US today", "For many it’s a day to get together and give thanks, and others mark it differently", "Thank someone who helped you when you were stuck"),
  yearly("ada-lovelace-day", ["2026-10-13", "2027-10-12"], 75, "Happy Ada Lovelace Day", "Today’s for the women doing great work in science, tech, engineering and math", "Whose work should more people know about?"),
  yearly("programmers-day", ["2026-09-13", "2027-09-13", "2028-09-12"], 70, "Happy Programmers’ Day!", "It’s day 256 of the year, one for every value a byte can hold", "Shoutout to whoever left the comment that saved your afternoon"),
  pending("eid-al-fitr", "yearly", "TODO owner: verify local moon-sighting dates for Eid al-Fitr in 2026 and 2027."),
  pending("eid-al-adha", "yearly", "TODO owner: verify local observance dates for Eid al-Adha in 2026 and 2027."),

  anniversary("google", "Google", "1998-09-04", "Its founders built a search engine at Stanford before they incorporated", "What’s one thing you could make easier to find?"),
  anniversary("microsoft", "Microsoft", "1975-04-04", "It started out writing software for early PCs", "What can you build for the gear people already have?"),
  anniversary("apple", "Apple", "1976-04-01", "The founders got started selling the Apple I computer board", "Who could try your first version this week?"),
  anniversary("amazon", "Amazon", "1994-07-05", "It started out selling books online", "What’s one problem you’d happily spend a year on?"),
  anniversary("facebook", "Facebook", "2004-02-04", "It launched for Harvard students before becoming part of Meta", "What would bring your first users back tomorrow?"),
  anniversary("netflix", "Netflix", "1997-08-29", "It started by mailing out rental DVDs", "Is there an easier way to get what you make to people?"),
  anniversary("nvidia", "NVIDIA", "1993-04-05", "It got its start making graphics chips for PCs", "What’s the slow bit you’d tackle first?"),
  anniversary("intel", "Intel", "1968-07-18", "It started out making memory chips", "What’s one number you can measure before you change anything?"),
  anniversary("ibm", "IBM", "1911-06-16", "Its predecessor brought together makers of tabulating machines and other equipment", "Where could two of your tools fit together better?"),
  anniversary("samsung", "Samsung", "1938-03-01", "The group started out as a trading business in Korea", "What keeps coming up in your user feedback?"),
  anniversary("sony", "Sony", "1946-05-07", "It started out as an electronics company called Tokyo Tsushin Kogyo", "Try fixing a tool you use before replacing it"),
  anniversary("toyota", "Toyota Motor", "1937-08-28", "Toyota’s car business grew out of a loom maker’s division", "What’s one repeated task you could make easier?"),
  anniversary("tesla", "Tesla", "2003-07-01", "It was founded to make electric cars", "What’s the first thing you’d test on a new build?"),
  anniversary("github", "GitHub", "2008-04-10", "Its public launch made it easier to share and work together on Git repos", "Could a new contributor get set up in ten minutes?"),
  anniversary("linux", "Linux kernel", "1991-08-25", "Linus Torvalds first announced it publicly on a Minix newsgroup", "Share the rough version while there’s still time for feedback"),
  anniversary("wikipedia", "Wikipedia", "2001-01-15", "It launched as an encyclopedia anyone could edit", "Leave a note for the next person making an edit"),
  anniversary("linkedin", "LinkedIn", "2003-05-05", "It launched publicly as a place to make professional contacts", "Make it easy for people to find what you’re working on"),
  anniversary("oracle", "Oracle", "1977-06-16", "It started as Software Development Laboratories and built a relational database", "Write down what you want your data to tell you"),
  anniversary("ebay", "eBay", "1995-09-03", "It started out as AuctionWeb, an online auction site", "Watch what people do with your first release"),
  anniversary("hp", "Hewlett-Packard", "1939-01-01", "The founders teamed up to make electronic test equipment", "What tool helps you catch mistakes sooner?"),
  anniversary("lenovo", "Lenovo", "1984-11-01", "It started out as a small computer business in Beijing", "Ask the people who’ll set up your build what they need"),
  anniversary("xiaomi", "Xiaomi", "2010-04-06", "It made phone software before selling phones of its own", "Ask early users what still feels clunky"),
  anniversary("tencent", "Tencent", "1998-11-11", "One of its early projects was the messaging service that became QQ", "What’s the one thing your users do over and over?"),
  anniversary("tsmc", "TSMC", "1987-02-21", "It was founded as a chip foundry", "What could someone else build with the tools you make?"),
  anniversary("siemens", "Siemens", "1847-10-01", "It started out making telegraphs in Berlin", "What has to keep working when things get messy?"),
  anniversary("bosch", "Bosch", "1886-11-15", "It started as a workshop for precision mechanics and electrical engineering", "Make the smallest parts easy to check"),
  anniversary("philips", "Philips", "1891-05-15", "It started out making lamps in Eindhoven", "Can you make your prototype twice?"),
  anniversary("walmart", "Walmart", "1962-07-02", "The first Walmart opened in Rogers, Arkansas", "What’s one everyday task you could make quicker for people?"),
  anniversary("costco", "Costco", "1983-09-15", "The first Costco warehouse opened in Seattle", "What’s one decision your team shouldn’t have to make twice?"),
  anniversary("ikea", "IKEA", "1943-07-28", "It started out selling small household goods in Sweden", "Could someone follow your instructions on the first try?"),
  anniversary("nike", "Nike", "1964-01-25", "It started out distributing running shoes as Blue Ribbon Sports", "Watch someone use your build where they actually need it"),
  anniversary("adidas", "Adidas", "1949-08-18", "Adi Dassler registered it as a sports shoe business", "Ask people which part wears out first"),
  anniversary("disney", "Disney", "1923-10-16", "It started as the Disney Brothers Cartoon Studio", "Show someone the rough draft while you can still change it"),
  anniversary("warner-bros", "Warner Bros.", "1923-04-04", "The Warner brothers incorporated their film business on this day", "Give a shoutout to someone who did the work behind the scenes"),
  anniversary("coca-cola", "The Coca-Cola Company", "1892-01-29", "It incorporated to grow the Coca-Cola business", "Can you repeat the process before you scale it?"),
  anniversary("mcdonalds", "McDonald’s", "1940-05-15", "The McDonald brothers opened their first restaurant in San Bernardino", "Where are people stuck waiting in something you built?"),
  anniversary("starbucks", "Starbucks", "1971-03-30", "The first Seattle store sold coffee beans and related goods", "Which small detail makes people come back?"),
  anniversary("pg", "Procter & Gamble", "1837-10-31", "It started as a Cincinnati partnership making soap and candles", "What tool could two teams share?"),
  anniversary("roche", "Roche", "1896-10-01", "It started as a pharmaceutical company in Basel", "Leave notes so someone else can check your results"),
  anniversary("bp", "BP", "1909-04-14", "Its predecessor incorporated as the Anglo-Persian Oil Company", "Write down what your build depends on"),
  anniversary("exxonmobil", "ExxonMobil", "1999-11-30", "Exxon and Mobil merged to form the company", "What needs to keep working when two projects join up?"),
  anniversary("boeing", "Boeing", "1916-07-15", "It started as Pacific Aero Products, an aircraft maker", "Give someone time to check your design on their own"),
  anniversary("airbus", "Airbus", "1970-12-18", "It began as a group of European aircraft makers", "Agree on how the parts fit before splitting up the build"),
  anniversary("ford", "Ford Motor Company", "1903-06-16", "It incorporated in Detroit to make cars", "What step keeps holding up your work?"),
  anniversary("gm", "General Motors", "1908-09-16", "It started as a holding company in Flint, Michigan", "Give your team room to make the small calls themselves"),
  anniversary("volkswagen", "Volkswagen", "1937-05-28", "Its predecessor was set up in Nazi Germany to develop a mass-market car", "Ask who bears the cost of how something gets built"),
  anniversary("bmw", "BMW", "1916-03-07", "BMW traces its founding to a company that made aircraft", "What skills would still help if your project changed direction?"),
  anniversary("mercedes-benz", "Mercedes-Benz", "1926-06-28", "The brand grew out of the merger of Benz and Daimler’s motor company", "Sort out names and ownership when two projects join"),
  anniversary("honda", "Honda Motor", "1948-09-24", "The company grew out of fitting engines to bicycles", "Try the cheap version first and see what you learn"),
  anniversary("hyundai", "Hyundai Motor", "1967-12-29", "It started in South Korea and assembled cars with Ford early on", "What could you learn from how a partner builds?"),

  ...[
    "spacex", "openai", "youtube", "twitter-x", "airbnb", "uber", "spotify", "adobe",
    "cisco", "salesforce", "shopify", "stripe", "paypal", "dell", "alibaba", "baidu",
    "asml", "nokia", "ericsson", "visa", "mastercard", "jpmorgan", "goldman-sachs",
    "berkshire-hathaway", "pepsico", "nestle", "unilever", "johnson-johnson", "pfizer",
    "novartis", "shell", "chevron", "reliance", "tcs", "infosys", "wipro", "hdfc-bank",
    "icici-bank",
  ].map(id => pending(id, "anniversary", "TODO owner: verify the exact date and which founding milestone it represents.")),
];

export function isCalendarDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000")) return false;
  const time = new Date(date);
  return Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === date;
}

function matchesDate(entry, date) {
  const monthDay = date.slice(5);
  if (entry.type === "fixed") return entry.date === monthDay;
  if (entry.type === "yearly") {
    return Array.isArray(entry.dates) && entry.dates.every(isCalendarDate) && entry.dates.includes(date);
  }
  return entry.type === "anniversary" && isCalendarDate(entry.founded) &&
    date > entry.founded && entry.founded.slice(5) === monthDay;
}

export function selectGreeting(date, entries = calendarEntries) {
  if (!isCalendarDate(date)) return null;
  let best = null;
  for (const entry of entries) {
    if (!entry || entry.enabled === false || typeof entry.id !== "string" ||
        !/^[a-z][a-z0-9-]{0,63}$/.test(entry.id) ||
        !Number.isInteger(entry.priority) || !Array.isArray(entry.lines) ||
        entry.lines.length !== 3 || !entry.lines.every(line =>
          typeof line === "string" && line.trim() && !/[\r\n]/.test(line))) continue;
    const text = entry.lines.join("\n");
    if (text.length <= 280 && matchesDate(entry, date) && (!best || entry.priority > best.priority ||
        (entry.priority === best.priority && entry.id < best.id))) {
      best = { id: entry.id, priority: entry.priority, text };
    }
  }
  return best;
}
