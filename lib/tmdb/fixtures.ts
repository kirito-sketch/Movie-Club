// Sample data in TMDB's own response format, used when no TMDB_API_KEY is set (local
// development and tests). Image paths and trailer keys are real and were checked by hand;
// streaming services and some certificates are illustrative. The UI labels this "sample data".

import type { RawMovie, RawMultiItem, RawSearch } from "./normalize";

type Seed = {
  id: number;
  title: string;
  original?: string;
  date: string;
  runtime: number;
  genres: string[];
  overview: string;
  tagline: string;
  posters: string[];
  backdrops: string[];
  rating: number;
  popularity: number;
  trailer: string;
  cast: [string, string][];
  director: string[];
  writer: string[];
  dop: string;
  music: string;
  certs: Record<string, string>;
  stream: Record<string, [number, string][]>;
};

const SEEDS: Seed[] = [
  {
    id: 155,
    title: "The Dark Knight",
    date: "2008-07-16",
    runtime: 152,
    genres: ["Drama", "Action", "Crime", "Thriller"],
    overview:
      "Batman raises the stakes in his war on crime. With the help of Lt. Jim Gordon and District Attorney Harvey Dent, Batman sets out to dismantle the remaining criminal organizations that plague the streets. The partnership proves to be effective, but they soon find themselves prey to a reign of chaos unleashed by a rising criminal mastermind known to the terrified citizens of Gotham as the Joker.",
    tagline: "Welcome to a world without rules.",
    posters: ["/qJ2tW6WMUDux911r6m7haRef0WH.jpg"],
    backdrops: ["/dqK9Hag1054tghRQSqLSfrkvQnA.jpg"],
    rating: 8.5,
    popularity: 120,
    trailer: "EXeTwQWrcwY",
    cast: [["Christian Bale", "Bruce Wayne"], ["Heath Ledger", "Joker"], ["Aaron Eckhart", "Harvey Dent"], ["Michael Caine", "Alfred"], ["Maggie Gyllenhaal", "Rachel Dawes"], ["Gary Oldman", "James Gordon"], ["Morgan Freeman", "Lucius Fox"]],
    director: ["Christopher Nolan"],
    writer: ["Jonathan Nolan", "Christopher Nolan"],
    dop: "Wally Pfister",
    music: "Hans Zimmer",
    certs: { US: "PG-13", IN: "UA" },
    stream: { IN: [[8, "Netflix"]], US: [[1899, "Max"]] },
  },
  {
    id: 27205,
    title: "Inception",
    date: "2010-07-15",
    runtime: 148,
    genres: ["Action", "Science Fiction", "Adventure"],
    overview:
      "Cobb, a skilled thief who commits corporate espionage by infiltrating the subconscious of his targets, is offered a chance to regain his old life as payment for a task considered to be impossible: \"inception\", the implantation of another person's idea into a target's subconscious.",
    tagline: "Your mind is the scene of the crime.",
    posters: ["/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg", "/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg"],
    backdrops: ["/s3TBrRGB1iav7gFOCNx3H31MoES.jpg"],
    rating: 8.4,
    popularity: 110,
    trailer: "YoHD9XEInc0",
    cast: [["Leonardo DiCaprio", "Dom Cobb"], ["Joseph Gordon-Levitt", "Arthur"], ["Elliot Page", "Ariadne"], ["Tom Hardy", "Eames"], ["Ken Watanabe", "Saito"], ["Cillian Murphy", "Robert Fischer"], ["Marion Cotillard", "Mal"]],
    director: ["Christopher Nolan"],
    writer: ["Christopher Nolan"],
    dop: "Wally Pfister",
    music: "Hans Zimmer",
    certs: { US: "PG-13", IN: "UA" },
    stream: { IN: [[119, "Amazon Prime Video"]], US: [[1899, "Max"]] },
  },
  {
    id: 157336,
    title: "Interstellar",
    date: "2014-11-05",
    runtime: 169,
    genres: ["Adventure", "Drama", "Science Fiction"],
    overview:
      "The adventures of a group of explorers who make use of a newly discovered wormhole to surpass the limitations on human space travel and conquer the vast distances involved in an interstellar voyage.",
    tagline: "Mankind was born on Earth. It was never meant to die here.",
    posters: ["/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg"],
    backdrops: ["/xJHokMbljvjADYdit5fK5VQsXEG.jpg"],
    rating: 8.4,
    popularity: 140,
    trailer: "zSWdZVtXT7E",
    cast: [["Matthew McConaughey", "Cooper"], ["Anne Hathaway", "Brand"], ["Jessica Chastain", "Murph"], ["Mackenzie Foy", "Young Murph"], ["Michael Caine", "Professor Brand"], ["Matt Damon", "Mann"]],
    director: ["Christopher Nolan"],
    writer: ["Jonathan Nolan", "Christopher Nolan"],
    dop: "Hoyte van Hoytema",
    music: "Hans Zimmer",
    certs: { US: "PG-13", IN: "UA" },
    stream: { IN: [[119, "Amazon Prime Video"]], US: [[531, "Paramount Plus"]] },
  },
  {
    id: 496243,
    title: "Parasite",
    original: "기생충",
    date: "2019-05-30",
    runtime: 133,
    genres: ["Comedy", "Thriller", "Drama"],
    overview:
      "All unemployed, Ki-taek's family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.",
    tagline: "Act like you own the place.",
    posters: ["/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg"],
    backdrops: ["/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg"],
    rating: 8.5,
    popularity: 70,
    trailer: "5xH0HfJHsaY",
    cast: [["Song Kang-ho", "Kim Ki-taek"], ["Lee Sun-kyun", "Park Dong-ik"], ["Cho Yeo-jeong", "Choi Yeon-gyo"], ["Choi Woo-shik", "Kim Ki-woo"], ["Park So-dam", "Kim Ki-jung"], ["Lee Jung-eun", "Gook Moon-gwang"]],
    director: ["Bong Joon Ho"],
    writer: ["Bong Joon Ho", "Han Jin-won"],
    dop: "Hong Kyung-pyo",
    music: "Jung Jae-il",
    certs: { US: "R", IN: "A" },
    stream: { IN: [[119, "Amazon Prime Video"]], US: [[1899, "Max"]] },
  },
  {
    id: 129,
    title: "Spirited Away",
    original: "千と千尋の神隠し",
    date: "2001-07-20",
    runtime: 125,
    genres: ["Animation", "Family", "Fantasy"],
    overview:
      "A young girl, Chihiro, becomes trapped in a strange new world of spirits. When her parents undergo a mysterious transformation, she must call upon the courage she never knew she had to free her family.",
    tagline: "Nothing that happens is ever forgotten, even if you can't remember it.",
    posters: ["/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg"],
    backdrops: ["/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg"],
    rating: 8.5,
    popularity: 90,
    trailer: "ByXuk9QqQkk",
    cast: [["Rumi Hiiragi", "Chihiro (voice)"], ["Miyu Irino", "Haku (voice)"], ["Mari Natsuki", "Yubaba (voice)"], ["Bunta Sugawara", "Kamaji (voice)"]],
    director: ["Hayao Miyazaki"],
    writer: ["Hayao Miyazaki"],
    dop: "Atsushi Okui",
    music: "Joe Hisaishi",
    certs: { US: "PG", IN: "U" },
    stream: { IN: [[8, "Netflix"]], US: [[1899, "Max"]] },
  },
  {
    id: 680,
    title: "Pulp Fiction",
    date: "1994-09-10",
    runtime: 154,
    genres: ["Thriller", "Crime"],
    overview:
      "A burger-loving hit man, his philosophical partner, a drug-addled gangster's moll and a washed-up boxer converge in this sprawling, comedic crime caper. Their adventures unfurl in three stories that ingeniously trip back and forth in time.",
    tagline: "Just because you are a character doesn't mean you have character.",
    posters: ["/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg", "/vQWk5YBFWF4bZaofAbv0tShwBvQ.jpg"],
    backdrops: ["/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg"],
    rating: 8.5,
    popularity: 85,
    trailer: "s7EdQ4FqbhY",
    cast: [["John Travolta", "Vincent Vega"], ["Samuel L. Jackson", "Jules Winnfield"], ["Uma Thurman", "Mia Wallace"], ["Bruce Willis", "Butch Coolidge"], ["Ving Rhames", "Marsellus Wallace"], ["Tim Roth", "Pumpkin"]],
    director: ["Quentin Tarantino"],
    writer: ["Quentin Tarantino", "Roger Avary"],
    dop: "Andrzej Sekuła",
    music: "Karyn Rachtman",
    certs: { US: "R", IN: "A" },
    stream: { IN: [[119, "Amazon Prime Video"]] },
  },
  {
    id: 238,
    title: "The Godfather",
    date: "1972-03-14",
    runtime: 175,
    genres: ["Drama", "Crime"],
    overview:
      "Spanning the years 1945 to 1955, a chronicle of the fictional Italian-American Corleone crime family. When organized crime family patriarch, Vito Corleone barely survives an attempt on his life, his youngest son, Michael steps in to take care of the would-be killers, launching a campaign of bloody revenge.",
    tagline: "An offer you can't refuse.",
    posters: ["/3bhkrj58Vtu7enYsRolD1fZdja1.jpg"],
    backdrops: ["/tmU7GeKVybMWFButWEGl2M4GeiP.jpg"],
    rating: 8.7,
    popularity: 95,
    trailer: "UaVTIH8mujA",
    cast: [["Marlon Brando", "Don Vito Corleone"], ["Al Pacino", "Michael Corleone"], ["James Caan", "Sonny Corleone"], ["Robert Duvall", "Tom Hagen"], ["Diane Keaton", "Kay Adams"], ["John Cazale", "Fredo Corleone"]],
    director: ["Francis Ford Coppola"],
    writer: ["Mario Puzo", "Francis Ford Coppola"],
    dop: "Gordon Willis",
    music: "Nino Rota",
    certs: { US: "R", IN: "A" },
    stream: { US: [[531, "Paramount Plus"]] },
  },
  {
    id: 550,
    title: "Fight Club",
    date: "1999-10-15",
    runtime: 139,
    genres: ["Drama"],
    overview:
      "A ticking-time-bomb insomniac and a slippery soap salesman channel primal male aggression into a shocking new form of therapy. Their concept catches on, with underground \"fight clubs\" forming in every town, until an eccentric gets in the way and ignites an out-of-control spiral toward oblivion.",
    tagline: "Mischief. Mayhem. Soap.",
    posters: ["/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg"],
    backdrops: ["/hZkgoQYus5vegHoetLkCJzb17zJ.jpg"],
    rating: 8.4,
    popularity: 80,
    trailer: "qtRKdVHc-cE",
    cast: [["Edward Norton", "Narrator"], ["Brad Pitt", "Tyler Durden"], ["Helena Bonham Carter", "Marla Singer"], ["Meat Loaf", "Robert Paulson"], ["Jared Leto", "Angel Face"]],
    director: ["David Fincher"],
    writer: ["Jim Uhls"],
    dop: "Jeff Cronenweth",
    music: "The Dust Brothers",
    certs: { US: "R", IN: "A" },
    stream: { IN: [[8, "Netflix"]], US: [[9, "Amazon Prime Video"]] },
  },
];

const NOLAN: RawMultiItem = {
  id: 525,
  media_type: "person",
  name: "Christopher Nolan",
  profile_path: null,
  popularity: 30,
  known_for_department: "Directing",
  known_for: [],
};

function img(file_path: string, w: number, h: number, lang: string | null) {
  return { file_path, width: w, height: h, iso_639_1: lang, vote_average: 5 };
}

function rawMovie(s: Seed): RawMovie {
  let id = s.id * 100;
  const person = (name: string) => {
    id += 1;
    return { id, name, profile_path: null };
  };
  return {
    id: s.id,
    title: s.title,
    original_title: s.original ?? s.title,
    release_date: s.date,
    runtime: s.runtime,
    genres: s.genres.map((name, i) => ({ id: i + 1, name })),
    overview: s.overview,
    tagline: s.tagline,
    poster_path: s.posters[0],
    backdrop_path: s.backdrops[0],
    vote_average: s.rating,
    vote_count: 20000,
    credits: {
      cast: s.cast.map(([name, character], order) => ({ ...person(name), character, order })),
      crew: [
        ...s.director.map((name) => ({ ...person(name), job: "Director", department: "Directing" })),
        ...s.writer.map((name) => ({ ...person(name), job: "Screenplay", department: "Writing" })),
        { ...person(s.dop), job: "Director of Photography", department: "Camera" },
        { ...person(s.music), job: "Original Music Composer", department: "Sound" },
      ],
    },
    videos: {
      results: [{ key: s.trailer, name: `${s.title} trailer`, site: "YouTube", type: "Trailer", official: true, iso_639_1: "en" }],
    },
    release_dates: {
      results: Object.entries(s.certs).map(([country, certification]) => ({
        iso_3166_1: country,
        release_dates: [{ certification, type: 3 }],
      })),
    },
    "watch/providers": {
      results: Object.fromEntries(
        Object.entries(s.stream).map(([country, list]) => [
          country,
          {
            link: `https://www.themoviedb.org/movie/${s.id}/watch?locale=${country}`,
            flatrate: list.map(([provider_id, provider_name], i) => ({ provider_id, provider_name, logo_path: null, display_priority: i })),
          },
        ]),
      ),
    },
    images: {
      posters: s.posters.map((p) => img(p, 1000, 1500, "en")),
      backdrops: s.backdrops.map((p) => img(p, 3840, 2160, null)),
      logos: [],
    },
  };
}

function searchItem(s: Seed): RawMultiItem {
  return {
    id: s.id,
    media_type: "movie",
    title: s.title,
    original_title: s.original ?? s.title,
    release_date: s.date,
    poster_path: s.posters[0],
    popularity: s.popularity,
  };
}

export function sampleMovie(id: number): RawMovie | null {
  const s = SEEDS.find((x) => x.id === id);
  return s ? rawMovie(s) : null;
}

/** A tiny stand-in for TMDB's multi-search: matches words in titles, cast and crew. */
export function sampleSearch(query: string): RawSearch {
  const q = query.toLowerCase().trim();
  const hits = SEEDS.filter((s) =>
    [s.title, s.original ?? "", ...s.director, ...s.cast.map((c) => c[0])].some((t) => t.toLowerCase().includes(q)),
  );
  const results: RawMultiItem[] = hits.map(searchItem);
  if ("christopher nolan".includes(q) || q.includes("nolan")) {
    const known = SEEDS.filter((s) => s.director.includes("Christopher Nolan")).map(searchItem);
    results.unshift({ ...NOLAN, known_for: known });
  }
  return { results };
}

export const SAMPLE_TITLE_IDS = SEEDS.map((s) => s.id);
