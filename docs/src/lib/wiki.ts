// The wiki's kinds of entry (cards, relics, potions, events, keywords), described once: their order, opening sentence,
// infobox, navigation groups and how their compendium filters and sorts. Pages and components read these instead of
// knowing about each kind.
import { token, type Dimension, type Toggle } from './compendium';
import {
	cardPoolOrder,
	cardTypeOrder,
	content,
	href,
	integration,
	rank,
	rarityOrder,
	refs,
	taxonomy,
	term,
	type Card,
	type GameEvent,
	type Potion,
	type Relic,
	type Term,
} from './data';

/** What every entry has. */
export interface Entry {
	id: string;
	slug: string;
	title: string;
	/** The integration it belongs to (another mod it needs, see src/lib/taxonomy.json), or null if it needs none. */
	integration: string | null;
	/**
	 * Its page, from the site's root: wiki/<kind>/<slug>/, or integrations/<key>/<kind>/<slug>/ for an integration's
	 * entry. Null only for the game's own keywords, which link to the community wiki instead.
	 */
	page: string | null;
	/** Where it's defined in the mod, if it's a class. */
	source?: { path: string; line: number };
	/** Its tooltips: keyword slugs, in the game's order. */
	tips: string[];
	searchText: string;
}

/** A row of an entry's infobox. `html` replaces `value` where it needs an icon or a link. */
export interface Fact {
	label: string;
	value: string;
	href?: string;
	html?: string;
}

/** A heading in a kind's navigation box. `html` replaces `title` where it has an icon or a link. */
export interface Group {
	title: string;
	html?: string;
}

export type KindKey = 'cards' | 'relics' | 'potions' | 'events' | 'keywords';
export type RefKind = 'card' | 'relic' | 'potion' | 'event' | 'keyword';

/** A section of an entry's page beyond the usual ones (an event's options and dialogue). HTML. */
export interface Section {
	id: string;
	title: string;
	html: string;
}

export interface Kind<T extends Entry> {
	key: KindKey;
	/** Its kind of inline reference (src/lib/refs.mjs). */
	ref: RefKind;
	singular: string;
	plural: string;
	/** The kind's compendium page. */
	page: string;
	/** One line about the kind, for the wiki's front page. */
	blurb: string;
	/** Every entry, in the compendium's default order (which is also the order of the previous/next links). */
	items: readonly T[];
	/** One plain sentence, for search engines and link previews. */
	summary: (item: T) => string;
	/** What it is in a few linked words, under its name in the infobox: "Uncommon Colorless Skill". HTML. */
	tagline: (item: T) => string;
	/** The entry page's opening sentence. HTML: everything it names is a link. */
	lead: (item: T) => string;
	/** How to get it, if that can be said in general. HTML. */
	obtain: (item: T) => string | null;
	/** The entry's rules text, as HTML with keyword markers (for lists and hover boxes). */
	text: (item: T) => string;
	facts: (item: T) => Fact[];
	/** The heading an entry goes under in the navigation box at the bottom of each page. */
	group: (item: T) => Group;
	dimensions: readonly Dimension<T>[];
	/** Switches on the compendium (each sets data-t-<key> on it, for CSS). */
	toggles?: Toggle[];
	/** Extra sections of an entry's page, after "Obtaining". */
	sections?: (item: T) => Section[];
	/** How the compendium lays items out: card faces, tiles, or a list of wide rows (events, with their picture). */
	layout: 'cards' | 'tiles' | 'list';
}

const byTitle = (a: Entry, b: Entry) => a.title.localeCompare(b.title);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const article = (word: string) => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const keyword = (slug: string, label?: string) => refs.ref('keyword', slug, { label });
const link = (path: string, label: string) => `<a href="${href(path)}">${escape(label)}</a>`;

/**
 * Where an entry is listed: its kind's compendium (`page`), or for an integration's entry, that kind's compendium on
 * the integration's page, whose URL parameters carry the kind as a prefix (IntegrationContent gives each one the kind's
 * key as its id). Links from an entry's page to "its" list go here, so they lead to a list it is in.
 */
type Listing = { page: string; prefix: string };
const listing = (page: string, item: Entry): Listing =>
	item.integration
		? { page: integration(item.integration).page, prefix: `${page.split('/').filter(Boolean).pop()}-` }
		: { page, prefix: '' };

/** A link to a kind's compendium (see listing), filtered to one value of one of its dimensions. */
const filteredHref = (list: Listing, key: string, value: string) => href(`${list.page}?${list.prefix}${key}=${token(value)}`);
const filtered = (list: Listing, key: string, value: string, label = value) =>
	`<a href="${filteredHref(list, key, value)}">${escape(label)}</a>`;

/** An entry named on its own page: its icon and name in bold, with no link or hover box. */
const self = (kind: RefKind, item: Entry) => `<strong>${refs.ref(kind, item.slug, { link: false, tip: false })}</strong>`;

/** The drinks an entry hands out: its tooltips that are drinks, lightest first. */
const drinksOf = (item: Entry) => item.tips.filter((slug) => term(slug).kind === 'drink');
const drinkDimension = <T extends Entry>(): Dimension<T> => ({
	key: 'drink',
	label: 'Drink',
	facet: drinksOf,
	order: content.glossary.map((t) => t.slug),
	display: (slug) => term(slug).title,
	icon: (slug) => term(slug).icon,
});

const rarityDimension = <T extends { rarity: string }>(): Dimension<T> => ({
	key: 'rarity',
	label: 'Rarity',
	facet: (item) => item.rarity,
	order: rarityOrder,
	sort: (item) => rank(rarityOrder, item.rarity),
});

const nameDimension = <T extends Entry>(): Dimension<T> => ({ key: 'name', label: 'Name', sort: (item) => item.title });

// --- Cards ----------------------------------------------------------------------------------------------------------

const pools = new Map(Object.values(taxonomy.cardPools).map((pool) => [pool.key, pool]));
const characters = new Map(content.characters.map((character) => [character.key, character]));
const cardsPage = 'wiki/cards/';

/** A card's pool as a link to the cards in it, with the character's icon if it's a character's. */
function poolLink(card: Card) {
	const icon = card.character ? characters.get(card.character)?.icon : null;
	const image = icon ? `<img class="sts-ref__icon" src="${href(icon)}" alt="" loading="lazy">` : '';
	return `<a class="sts-ref" href="${filteredHref(listing(cardsPage, card), 'pool', card.pool)}">${image}${escape(card.poolName)}</a>`;
}

/** Cards in cost order: X after numbers, unplayable last. */
const costRank = (card: Card) => (typeof card.cost === 'number' ? card.cost : card.cost === 'X' ? 98 : 99);

export const cards: Kind<Card> = {
	key: 'cards',
	ref: 'card',
	singular: 'card',
	plural: 'cards',
	page: cardsPage,
	blurb: 'The colorless Tavern set, one card for each character, and a curse.',
	layout: 'cards',
	toggles: [{ key: 'upgraded', label: 'Show upgrades' }],
	items: [...content.cards].sort(
		(a, b) =>
			rank(cardPoolOrder, a.pool) - rank(cardPoolOrder, b.pool) ||
			rank(rarityOrder, a.rarity) - rank(rarityOrder, b.rarity) ||
			costRank(a) - costRank(b) ||
			byTitle(a, b)
	),
	summary: (card) =>
		`${card.title}: ${article(card.rarity)} ${lower(card.rarity)} ${card.poolName} ${lower(card.type)} from Slay the Spirits. ${card.searchText}`,
	// "Uncommon Colorless Skill": each word once (a curse is Curse in all three).
	tagline: (card) =>
		[
			[card.rarity, filtered(listing(cardsPage, card), 'rarity', card.rarity)],
			[card.poolName, poolLink(card)],
			[card.type, filtered(listing(cardsPage, card), 'type', card.type)],
		]
			.filter(([word], index, all) => all.findIndex(([other]) => other === word) === index)
			.map(([, html]) => html)
			.join(' '),
	// "Down the Hatch is a 2 [energy] cost Uncommon Attack card for the [icon] Ironclad."
	lead: (card) => {
		const cost =
			card.cost === null
				? `an ${filtered(listing(cardsPage, card), 'cost', 'Unplayable', 'unplayable')}`
				: `a ${filtered(listing(cardsPage, card), 'cost', String(card.cost))} <img class="sts-ref__icon sts-ref__icon--energy" src="${href(card.look.energy ?? '')}" alt="Energy"> cost`;
		const words = [
			card.rarity === card.type ? null : filtered(listing(cardsPage, card), 'rarity', card.rarity),
			card.character || card.poolName === card.type ? null : poolLink(card),
			filtered(listing(cardsPage, card), 'type', card.type),
		].filter(Boolean);
		const whose = card.character ? ` for the ${refs.ref('character', card.character)}` : '';
		return `${self('card', card)} is ${cost} ${words.join(' ')} ${link(listing(cardsPage, card).page, 'card')}${whose}.`;
	},
	obtain: (card) => (card.found ? refs.inline(card.found) : null),
	text: (card) => card.text.combined,
	facts: (card) => [
		card.character
			? { label: 'Character', value: card.poolName, html: refs.ref('character', card.character) }
			: { label: 'Pool', value: card.poolName, href: filteredHref(listing(cardsPage, card), 'pool', card.pool) },
		{ label: 'Type', value: card.type, href: filteredHref(listing(cardsPage, card), 'type', card.type) },
		{ label: 'Rarity', value: card.rarity, href: filteredHref(listing(cardsPage, card), 'rarity', card.rarity) },
		{
			label: 'Cost',
			value: card.cost === null ? 'Unplayable' : `${card.cost}`,
			href: filteredHref(listing(cardsPage, card), 'cost', card.cost === null ? 'Unplayable' : String(card.cost)),
		},
		{ label: 'Target', value: card.target },
		...(card.keywords.length
			? [{ label: 'Keywords', value: card.keywords.join(', '), html: card.keywords.map((k) => keyword(k)).join(', ') }]
			: []),
		{
			label: 'Upgrade',
			value: card.upgradable ? card.upgrade.map((change) => `${change.label} ${change.from} → ${change.to}`).join(', ') : "Can't be upgraded",
		},
	],
	group: (card) => ({ title: card.poolName, html: poolLink(card) }),
	dimensions: [
		{
			key: 'pool',
			label: 'Pool',
			facet: (card) => card.pool,
			order: cardPoolOrder,
			display: (key) => pools.get(key)?.name ?? key,
			color: (key) => pools.get(key)?.color,
			icon: (key) => characters.get(key)?.icon,
		},
		{
			key: 'type',
			label: 'Type',
			facet: (card) => card.type,
			order: cardTypeOrder,
			sort: (card) => rank(cardTypeOrder, card.type),
		},
		rarityDimension<Card>(),
		{
			key: 'cost',
			label: 'Cost',
			facet: (card) => (card.cost === null ? 'Unplayable' : String(card.cost)),
			sort: costRank,
		},
		drinkDimension<Card>(),
		{ key: 'keyword', label: 'Keyword', facet: (card) => card.keywords, order: [...taxonomy.cardKeywords.before, ...taxonomy.cardKeywords.after] },
		nameDimension<Card>(),
	],
};

// --- Relics ---------------------------------------------------------------------------------------------------------

const relicsPage = 'wiki/relics/';

export const relics: Kind<Relic> = {
	key: 'relics',
	ref: 'relic',
	singular: 'relic',
	plural: 'relics',
	page: relicsPage,
	blurb: 'Found only by taking a Shot at a rest site.',
	layout: 'tiles',
	items: [...content.relics].sort((a, b) => rank(rarityOrder, a.rarity) - rank(rarityOrder, b.rarity) || byTitle(a, b)),
	summary: (relic) => `${relic.title}: a ${relic.poolName} relic from Slay the Spirits. ${relic.searchText}`,
	tagline: (relic) => `${escape(relic.poolName ?? '')} ${link(listing(relicsPage, relic).page, 'relic')}`,
	lead: (relic) => `${self('relic', relic)} is a ${link(listing(relicsPage, relic).page, `${relic.poolName} relic`)}.`,
	obtain: (relic) => (relic.found ? refs.inline(relic.found) : null),
	text: (relic) => relic.description,
	facts: (relic) => [
		{ label: 'Rarity', value: relic.rarity },
		{ label: 'Set', value: relic.poolName ?? '', href: filteredHref(listing(relicsPage, relic), 'set', relic.poolName ?? '') },
	],
	group: (relic) => ({ title: `${relic.poolName} relics` }),
	dimensions: [
		{ key: 'set', label: 'Set', facet: (relic) => relic.poolName, order: Object.values(taxonomy.relicPools).map((pool) => pool.name) },
		rarityDimension<Relic>(),
		drinkDimension<Relic>(),
		nameDimension<Relic>(),
	],
};

// --- Potions --------------------------------------------------------------------------------------------------------

const potionsPage = 'wiki/potions/';

/** "a Sip" or "2 Sips", linked to the Sip keyword. */
const sipsOf = (potion: Potion) =>
	potion.sips === 1 ? `a ${keyword(potion.drink)}` : `${potion.sips} ${keyword(potion.drink, `${term(potion.drink).title}s`)}`;

export const potions: Kind<Potion> = {
	key: 'potions',
	ref: 'potion',
	singular: 'potion',
	plural: 'potions',
	page: potionsPage,
	blurb: 'Potions you drink for real.',
	layout: 'tiles',
	items: [...content.potions].sort((a, b) => rank(rarityOrder, a.rarity) - rank(rarityOrder, b.rarity) || byTitle(a, b)),
	summary: (potion) => `${potion.title}: ${article(potion.rarity)} ${lower(potion.rarity)} potion from Slay the Spirits. ${potion.searchText}`,
	tagline: (potion) => `${filtered(listing(potionsPage, potion), 'rarity', potion.rarity)} ${link(listing(potionsPage, potion).page, 'potion')}`,
	lead: (potion) =>
		`${self('potion', potion)} is ${article(potion.rarity)} ${filtered(listing(potionsPage, potion), 'rarity', potion.rarity)} ${link(listing(potionsPage, potion).page, 'potion')}. Using it means taking ${sipsOf(potion)} for real.`,
	obtain: (potion) => (potion.found ? refs.inline(potion.found) : null),
	text: (potion) => potion.description,
	facts: (potion) => [
		{ label: 'Rarity', value: potion.rarity, href: filteredHref(listing(potionsPage, potion), 'rarity', potion.rarity) },
		{ label: 'Drink', value: term(potion.drink).title, html: `${sipsOf(potion)} (+${potion.sips * term(potion.drink).tipsy} ${keyword('tipsy')})` },
		{ label: 'Target', value: potion.target, href: filteredHref(listing(potionsPage, potion), 'target', potion.target) },
		{ label: 'Use', value: potion.usage },
		{ label: 'Character', value: potion.poolName ?? '' },
	],
	group: (potion) => ({ title: potion.rarity, html: filtered(listing(potionsPage, potion), 'rarity', potion.rarity) }),
	dimensions: [
		rarityDimension<Potion>(),
		drinkDimension<Potion>(),
		{ key: 'target', label: 'Target', facet: (potion) => potion.target },
		nameDimension<Potion>(),
	],
};

// --- Events ---------------------------------------------------------------------------------------------------------

const eventsPage = 'wiki/events/';
type Option = GameEvent['options'][number];

/** An option's name the way the community wiki writes them: bold, in brackets. */
const optionName = (title: string) => `<strong>[${escape(title)}]</strong>`;
/** An option's effect, with its locked version's reason if it has one. */
const optionEffect = (option: Option) =>
	refs.terms(option.text, 'link') +
	(option.locked ? ` <span class="sts-muted">(${escape(option.locked.title)}: ${refs.terms(option.locked.text, 'link')})</span>` : '');
/** The event's text, as the game shows it, in a quote. */
const quote = (html: string) => `<blockquote class="sts-dialogue">${refs.terms(html, 'hover')}</blockquote>`;

export const events: Kind<GameEvent> = {
	key: 'events',
	ref: 'event',
	singular: 'event',
	plural: 'events',
	page: eventsPage,
	blurb: 'Bars that turn up in "?" rooms, where the drinks are your choice.',
	layout: 'list',
	items: [...content.events].sort(byTitle),
	summary: (event) => `${event.title}: an event from Slay the Spirits. ${event.options.map((o) => o.title).join(', ')}.`,
	tagline: (event) => `Tavern ${link(listing(eventsPage, event).page, 'Event')}`,
	lead: (event) => `${self('event', event)} is a Tavern ${link(listing(eventsPage, event).page, 'event')}. It has ${event.options.length} options.`,
	obtain: (event) => refs.inline(event.found),
	// For lists and hover boxes: each option and what it does.
	text: (event) => event.options.map((option) => `<span class="sts-gold">${escape(option.title)}:</span> ${option.text}`).join('<br>'),
	facts: (event) => [
		{ label: 'Acts', value: event.acts },
		{ label: 'Players', value: 'Multiplayer only' },
		{ label: 'Setting', value: 'Tavern Events', href: href('play/rule-sets/') },
		{ label: 'Options', value: String(event.options.length) },
	],
	sections: (event) => [
		{
			id: 'options',
			title: 'Options',
			html: `<ul>${event.options.map((option) => `<li>${optionName(option.title)} ${optionEffect(option)}</li>`).join('')}</ul>`,
		},
		{
			id: 'dialogue',
			title: 'Dialogue',
			html:
				quote(event.intro) +
				event.options
					.map(
						(option) =>
							`<p>${optionName(option.title)}</p>` +
							option.outcomes.map((outcome) => (outcome.label ? `<p class="sts-dialogue__label">${escape(outcome.label)}:</p>` : '') + quote(outcome.text)).join('')
					)
					.join(''),
		},
	],
	group: (event) => ({ title: event.acts }),
	dimensions: [drinkDimension<GameEvent>(), nameDimension<GameEvent>()],
};

// --- Keywords -------------------------------------------------------------------------------------------------------

const keywordsPage = 'wiki/keywords/';
/** What each kind of keyword is called. */
const termKinds: Record<string, string> = { drink: 'Drink', stat: 'Stat', power: 'Power', keyword: 'Card keyword', static: 'Game term', orb: 'Orb' };
const termKind = (entry: Term) => termKinds[entry.kind] ?? entry.kind;
const ladderLink = () => link('play/how-it-works/#the-drinks', 'drink ladder');

/** The mod's own keywords, which have pages here. The game's (content.glossary where !local) link to the community wiki. */
export const keywords: Kind<Term> = {
	key: 'keywords',
	ref: 'keyword',
	singular: 'keyword',
	plural: 'keywords',
	page: keywordsPage,
	blurb: 'The drinks, Tipsy and the other words in gold on Tavern content.',
	layout: 'tiles',
	items: content.glossary.filter((entry) => entry.local),
	summary: (entry) => `${entry.title}: a ${lower(termKind(entry))} in Slay the Spirits. ${entry.searchText}`,
	tagline: (entry) => filtered(listing(keywordsPage, entry), 'type', entry.kind, termKind(entry)),
	lead: (entry) =>
		entry.kind === 'drink'
			? `${self('keyword', entry)} is one of the drinks on the ${ladderLink()}.${(entry.tipsy ?? 0) > 0 ? ` Each one adds ${entry.tipsy} ${keyword('tipsy')}.` : ` It doesn't add any ${keyword('tipsy')}.`}`
			: `${self('keyword', entry)} is a ${filtered(listing(keywordsPage, entry), 'type', entry.kind, lower(termKind(entry)))} in Slay the Spirits.`,
	obtain: () => null,
	text: (entry) => entry.body,
	facts: (entry) => [
		{ label: 'Type', value: termKind(entry), href: filteredHref(listing(keywordsPage, entry), 'type', entry.kind) },
		...(entry.kind === 'drink' ? [{ label: 'Tipsy', value: `+${entry.tipsy}`, html: `+${entry.tipsy} ${keyword('tipsy')}` }] : []),
	],
	group: (entry) => ({ title: `${termKind(entry)}s`, html: filtered(listing(keywordsPage, entry), 'type', entry.kind, `${termKind(entry)}s`) }),
	dimensions: [
		{ key: 'type', label: 'Type', facet: (entry) => entry.kind, display: (kind) => termKinds[kind] ?? kind },
		nameDimension<Term>(),
	],
};

// --- All kinds ------------------------------------------------------------------------------------------------------

export const kinds = { cards, relics, potions, events, keywords } as const;

/** The wiki's front page. */
export const wikiPage = 'wiki/';

/** An entry's page. */
export const entryHref = (item: Entry) => href(item.page ?? '');

/**
 * A kind's entries from one source, in the kind's order: Slay the Spirits' own (`null`, what the wiki lists) or one
 * integration's (what its page under integrations/ lists). Entries are only ever listed, navigated and counted
 * alongside others from the same source.
 */
export const entriesOf = <T extends Entry>(kind: Kind<T>, source: string | null = null): T[] =>
	kind.items.filter((item) => item.integration === source);

/** The entries before and after one, in its kind's order, among those from the same source (see entriesOf). */
export function neighbors<T extends Entry>(kind: Kind<T>, item: T): { prev?: T; next?: T } {
	const items = entriesOf(kind, item.integration);
	const index = items.findIndex((other) => other.id === item.id);
	return { prev: items[index - 1], next: items[index + 1] };
}

/** Everything that has a keyword among its tooltips, by kind (kinds with nothing are left out). */
export function usedBy(slug: string): { kind: Kind<Entry>; items: Entry[] }[] {
	return (Object.values(kinds) as unknown as Kind<Entry>[])
		.map((kind) => ({ kind, items: kind.items.filter((item) => item.tips.includes(slug)) }))
		.filter((group) => group.items.length > 0);
}

/** A kind's entries from one source (see entriesOf) under their navigation headings, in the kind's order. */
export function grouped<T extends Entry>(kind: Kind<T>, source: string | null = null): { group: Group; items: T[] }[] {
	const groups = new Map<string, { group: Group; items: T[] }>();
	for (const item of entriesOf(kind, source)) {
		const group = kind.group(item);
		if (!groups.has(group.title)) groups.set(group.title, { group, items: [] });
		groups.get(group.title)!.items.push(item);
	}
	return [...groups.values()];
}

// --- Integrations ---------------------------------------------------------------------------------------------------

/** The overview of every integration. */
export const integrationsPage = 'integrations/';

/** A link to an integration's page. HTML. */
export const integrationLink = (key: string) => link(integration(key).page, integration(key).name);

/** What an integration adds, by kind (kinds with nothing are left out). */
export function integrationContent(key: string): { kind: Kind<Entry>; items: Entry[] }[] {
	return (Object.values(kinds) as unknown as Kind<Entry>[])
		.map((kind) => ({ kind, items: entriesOf(kind, key) }))
		.filter((group) => group.items.length > 0);
}
