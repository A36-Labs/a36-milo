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
  fixed("new-year", "01-01", 100, "Happy New Year!", "A new calendar year is a chance to look back and begin again.", "What would you like to make room for this year?"),
  fixed("christmas", "12-25", 100, "Merry Christmas to everyone celebrating.", "For many, it is a day for gathering, giving and rest.", "Wishing all of us a little time away from our screens."),
  fixed("womens-day", "03-08", 80, "Warm wishes on International Women’s Day.", "It recognizes women’s achievements and calls for equal rights.", "Give credit to a woman whose work helped yours."),
  fixed("pi-day", "03-14", 60, "Happy Pi Day!", "March 14 shares its digits with the start of π.", "Show someone a small thing you made with math."),
  fixed("health-day", "04-07", 65, "Warm wishes on World Health Day.", "It marks the founding of the World Health Organization and draws attention to public health.", "Build in room for a proper break today."),
  fixed("creativity-day", "04-21", 65, "Happy World Creativity and Innovation Day.", "It highlights creative work that helps solve shared problems.", "Try an idea on paper before writing the code."),
  fixed("earth-day", "04-22", 80, "Happy Earth Day.", "It brings people together to care for the places we live.", "If you’re building something, ask what it will take to maintain."),
  fixed("book-day", "04-23", 65, "Happy World Book and Copyright Day.", "UNESCO’s observance celebrates books, reading and the people who make them.", "Pass along a book that changed how you work."),
  fixed("museum-day", "05-18", 65, "Happy International Museum Day.", "It recognizes how museums preserve and share knowledge.", "Leave a short note explaining how your project got here."),
  fixed("environment-day", "06-05", 75, "Warm wishes on World Environment Day.", "It brings attention to environmental problems and ways to address them.", "Could one thing you maintain use fewer resources?"),
  fixed("oceans-day", "06-08", 65, "Happy World Oceans Day.", "It draws attention to the ocean and the communities that depend on it.", "Share an ocean science project worth learning from."),
  fixed("indigenous-peoples-day", "08-09", 75, "Warm wishes on the International Day of the World’s Indigenous Peoples.", "It recognizes Indigenous peoples’ rights, cultures and knowledge.", "Listen to Indigenous creators and credit their work on their terms."),
  fixed("youth-day", "08-12", 65, "Happy International Youth Day.", "It highlights the work and concerns of young people.", "Make space for a first-time contributor to lead a small piece."),
  fixed("literacy-day", "09-08", 65, "Warm wishes on International Literacy Day.", "It recognizes literacy as essential to learning and participation.", "Try making one set of instructions easier to read."),
  fixed("engineers-day-india", "09-15", 70, "Happy Engineers’ Day to those celebrating in India.", "It honors engineer M. Visvesvaraya on his birth anniversary.", "Thank someone who quietly keeps a system working."),
  fixed("peace-day", "09-21", 75, "Warm wishes on the International Day of Peace.", "It calls attention to peace and nonviolence.", "Give a difficult conversation room to slow down."),
  fixed("access-to-information-day", "09-28", 65, "Warm wishes on the International Day for Universal Access to Information.", "It recognizes the public’s right to seek and receive information.", "Make one useful project decision easier to find."),
  fixed("teachers-day", "10-05", 65, "Happy World Teachers’ Day!", "It recognizes teachers’ work and their role in education.", "Send a thank-you to someone who taught you a skill."),
  fixed("mental-health-day", "10-10", 75, "Take care this World Mental Health Day.", "It raises awareness and encourages better mental health support.", "Make space to step away when you need to."),
  fixed("day-of-the-girl", "10-11", 70, "Warm wishes on the International Day of the Girl.", "It recognizes girls’ rights and the barriers they face.", "Help make a learning space welcoming to its newest members."),
  fixed("un-day", "10-24", 65, "Warm wishes on United Nations Day.", "It marks the day the UN Charter entered into force.", "Share what helped your team work across borders."),
  fixed("science-day", "11-10", 65, "Happy World Science Day for Peace and Development.", "It highlights how science can serve society.", "Share an observation that made you change your mind."),
  fixed("volunteer-day", "12-05", 65, "Happy International Volunteer Day.", "It recognizes people who give their time to help others.", "Thank a volunteer who made your community easier to join."),
  fixed("human-rights-day", "12-10", 80, "Warm wishes on Human Rights Day.", "It marks the adoption of the Universal Declaration of Human Rights.", "Check who can access the tools you make."),
  fixed("education-day", "01-24", 65, "Happy International Day of Education.", "It recognizes learning as a right and a shared responsibility.", "Share something useful you wish you’d learned earlier."),

  yearly("lunar-new-year", ["2026-02-17", "2027-02-06"], 100, "Happy Lunar New Year to everyone celebrating.", "Many communities mark the new year with gatherings and traditions of their own.", "Wishing you a good start and time with people you care about."),
  yearly("holi", ["2026-03-04", "2027-03-22"], 100, "Happy Holi to everyone celebrating.", "The festival welcomes spring and is often celebrated with color and gatherings.", "May you have time to enjoy something playful today."),
  yearly("diwali", ["2026-11-08", "2027-10-29"], 100, "Happy Diwali to everyone celebrating.", "The festival of lights is observed in different ways across communities.", "Wishing you time to rest and begin something with care."),
  yearly("hanukkah", ["2026-12-04", "2027-12-24"], 95, "Wishing a warm Hanukkah to everyone celebrating.", "The Jewish Festival of Lights begins this evening and lasts eight nights.", "May you have time to reconnect with people close to you."),
  yearly("us-thanksgiving", ["2026-11-26", "2027-11-25"], 75, "Warm wishes to everyone observing Thanksgiving in the United States.", "Many use the day to gather and give thanks, while others mark it differently.", "Thank someone who helped when you were stuck."),
  yearly("ada-lovelace-day", ["2026-10-13", "2027-10-12"], 75, "Happy Ada Lovelace Day.", "It celebrates the achievements of women in science, technology, engineering and mathematics.", "Share a contribution that more people should know about."),
  yearly("programmers-day", ["2026-09-13", "2027-09-13", "2028-09-12"], 70, "Happy Programmers’ Day!", "It falls on the 256th day of the year, a nod to the values in a byte.", "Thank someone who left thoughtful notes in their code."),
  pending("eid-al-fitr", "yearly", "TODO owner: verify local moon-sighting dates for Eid al-Fitr in 2026 and 2027."),
  pending("eid-al-adha", "yearly", "TODO owner: verify local observance dates for Eid al-Adha in 2026 and 2027."),

  anniversary("google", "Google", "1998-09-04", "It incorporated after its founders developed a web search engine at Stanford.", "Keep the central task easy to find and use."),
  anniversary("microsoft", "Microsoft", "1975-04-04", "It started by writing software for early personal computers.", "Build for the equipment people already have."),
  anniversary("apple", "Apple", "1976-04-01", "The founders started by selling the Apple I computer board.", "Put an early version in someone’s hands."),
  anniversary("amazon", "Amazon", "1994-07-05", "The company started as an online bookseller.", "Pick one problem you can learn deeply."),
  anniversary("facebook", "Facebook", "2004-02-04", "The service that became part of Meta launched for Harvard students.", "Give a small community a reason to return."),
  anniversary("netflix", "Netflix", "1997-08-29", "It started with DVD rentals by mail.", "Revisit the delivery method when users’ needs change."),
  anniversary("nvidia", "NVIDIA", "1993-04-05", "It started by developing graphics chips for personal computers.", "Find the part of the workload worth doing differently."),
  anniversary("intel", "Intel", "1968-07-18", "It began as a semiconductor company focused on memory chips.", "Work from a measurable problem."),
  anniversary("ibm", "IBM", "1911-06-16", "Its predecessor combined businesses making tabulating and other equipment.", "Leave a clear interface between tools."),
  anniversary("samsung", "Samsung", "1938-03-01", "The group began in Korea as a trading business.", "Keep track of what customers ask for repeatedly."),
  anniversary("sony", "Sony", "1946-05-07", "It began as Tokyo Tsushin Kogyo, an electronics company.", "Learn something by repairing a tool you rely on."),
  anniversary("toyota", "Toyota Motor", "1937-08-28", "The motor company grew out of a division of a loom manufacturer.", "Pick one recurring process to improve."),
  anniversary("tesla", "Tesla", "2003-07-01", "It was founded to develop electric cars.", "Test the assumption that makes the rest of the design possible."),
  anniversary("github", "GitHub", "2008-04-10", "Its public launch made it easier to share and collaborate on Git repositories.", "Make it easy for the next person to contribute."),
  anniversary("linux", "Linux kernel", "1991-08-25", "Linus Torvalds publicly announced the project on a Minix newsgroup.", "Ask for feedback while changes are still easy."),
  anniversary("wikipedia", "Wikipedia", "2001-01-15", "It launched as an encyclopedia that readers could edit.", "Leave enough context for the next editor."),
  anniversary("linkedin", "LinkedIn", "2003-05-05", "Its public launch introduced a network for professional contacts.", "Make your work easy for collaborators to find."),
  anniversary("oracle", "Oracle", "1977-06-16", "It began as Software Development Laboratories and built a relational database.", "Write down the questions your data should answer."),
  anniversary("ebay", "eBay", "1995-09-03", "The site started as AuctionWeb, an online auction service.", "Watch what people actually do with your first release."),
  anniversary("hp", "Hewlett-Packard", "1939-01-01", "The founders formed a partnership that made electronic test equipment.", "Invest in the tools that help you find mistakes."),
  anniversary("lenovo", "Lenovo", "1984-11-01", "It began as a small computing business in Beijing.", "Learn the needs of the people who will install your work."),
  anniversary("xiaomi", "Xiaomi", "2010-04-06", "It began by developing software for phones before selling its own handsets.", "Let early users tell you where the rough edges are."),
  anniversary("tencent", "Tencent", "1998-11-11", "Its early work included the messaging service that became QQ.", "Pay attention to the small interactions people repeat."),
  anniversary("tsmc", "TSMC", "1987-02-21", "It was founded as a dedicated semiconductor foundry.", "A well-defined service can give others room to invent."),
  anniversary("siemens", "Siemens", "1847-10-01", "It began as a telegraph company in Berlin.", "Write down what must work when conditions get messy."),
  anniversary("bosch", "Bosch", "1886-11-15", "It started as a workshop for precision mechanics and electrical engineering.", "Make the little mechanical details easy to inspect."),
  anniversary("philips", "Philips", "1891-05-15", "It began by making lamps in Eindhoven.", "Pick a useful prototype that you can make twice."),
  anniversary("walmart", "Walmart", "1962-07-02", "The first Walmart store opened in Rogers, Arkansas.", "Notice what makes an ordinary task easier for customers."),
  anniversary("costco", "Costco", "1983-09-15", "The first Costco warehouse opened in Seattle.", "Make recurring decisions simpler for the people doing the work."),
  anniversary("ikea", "IKEA", "1943-07-28", "It started as a Swedish business selling small household goods.", "Make instructions clear enough for a first attempt."),
  anniversary("nike", "Nike", "1964-01-25", "It began as Blue Ribbon Sports, a distributor of running shoes.", "Talk to people who will use the thing under real conditions."),
  anniversary("adidas", "Adidas", "1949-08-18", "Adi Dassler registered the company as a sports shoe business.", "Ask users what wears out first."),
  anniversary("disney", "Disney", "1923-10-16", "It began as the Disney Brothers Cartoon Studio.", "Show an unfinished draft while feedback can still help."),
  anniversary("warner-bros", "Warner Bros.", "1923-04-04", "The Warner brothers incorporated their film business.", "Give the people behind the work visible credit."),
  anniversary("coca-cola", "The Coca-Cola Company", "1892-01-29", "The company incorporated to develop the Coca-Cola business.", "Make a process repeatable before expanding it."),
  anniversary("mcdonalds", "McDonald’s", "1940-05-15", "The McDonald brothers opened their first restaurant in San Bernardino.", "See where a simpler workflow removes waiting."),
  anniversary("starbucks", "Starbucks", "1971-03-30", "Its first Seattle store sold coffee beans and related goods.", "Get good at the ordinary details."),
  anniversary("pg", "Procter & Gamble", "1837-10-31", "It began as a Cincinnati partnership making soap and candles.", "Look for tools two teams could share."),
  anniversary("roche", "Roche", "1896-10-01", "It began as a pharmaceutical company in Basel.", "Keep enough records for someone else to check the result."),
  anniversary("bp", "BP", "1909-04-14", "Its predecessor was incorporated as the Anglo-Persian Oil Company.", "Document where a system draws its resources."),
  anniversary("exxonmobil", "ExxonMobil", "1999-11-30", "It was formed by the merger of Exxon and Mobil.", "Inventory what needs to stay compatible when teams combine."),
  anniversary("boeing", "Boeing", "1916-07-15", "It began as Pacific Aero Products, an aircraft maker.", "Give someone independent time to check a design."),
  anniversary("airbus", "Airbus", "1970-12-18", "The original Airbus consortium brought European aircraft makers together.", "Agree on interfaces before splitting up a big build."),
  anniversary("ford", "Ford Motor Company", "1903-06-16", "It was incorporated in Detroit to manufacture automobiles.", "Improve the step that keeps holding up the work."),
  anniversary("gm", "General Motors", "1908-09-16", "It started as a holding company in Flint, Michigan.", "Agree on what a team can decide on its own."),
  anniversary("volkswagen", "Volkswagen", "1937-05-28", "Its predecessor was created in Nazi Germany to develop a mass-market car.", "Ask who is affected by the conditions under which something gets built."),
  anniversary("bmw", "BMW", "1916-03-07", "BMW dates its founding to a predecessor that made aircraft.", "Consider which skills still matter when the product changes."),
  anniversary("mercedes-benz", "Mercedes-Benz", "1926-06-28", "The brand dates to the combination of Benz and Daimler’s motor company.", "Make naming and ownership clear when two projects join."),
  anniversary("honda", "Honda Motor", "1948-09-24", "The company grew from work fitting engines to bicycles.", "Try an inexpensive version before scaling up the build."),
  anniversary("hyundai", "Hyundai Motor", "1967-12-29", "The motor company started in South Korea and initially assembled cars with Ford.", "Learn what you can from a partner’s production process."),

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
