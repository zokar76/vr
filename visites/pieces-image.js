// Reconnaît ce que montre une photo de logement, sur l'appareil. Modèle CLIP ViT-B/32 (OpenAI, licence MIT), 64 Mo, téléchargé une fois.
// Les descriptions (« a photo of a kitchen... ») sont déjà converties en vecteurs : le modèle de texte n'est pas nécessaire.
// Format : [catégorie, échelle, 512 valeurs sur 2 bits (±1, ±3) en base64]. Vecteurs centrés : seuls les écarts entre catégories comptent.
const PAQUET = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2', MODELE = 'Xenova/clip-vit-base-patch32';
const REPERES = [
  ['arrivee', 0.01041, 'CiziHIqTqH6gvUhwOuJiYiKQwNIDyKq6kOCDCqU4PYz+bq6XCwFCnhwMoGWGrBKYkED0JU4ogv5tmKBSqK6mzvsGLxthcVqtAkA0g6FrvwaYwQqo5BoyJkSoEMhoAciNAGOCLlmmQ+SIB+Mw2jsNOCIthYwEibNveCDAyqrAqCg'],
  ['arrivee', 0.01167, 'KKvuerAqpZxm4AgkwSFXVCHCq1pi2sPLRqDWeEKhItq8KCBXo4WcYIjsvTqrwJDJ1agGJ1s4O4soIozQMvIg7POqaE8cYBjs25ZoA/UqjioAtK+mHbCs4pgCh6AEoMKIKZiJ3pHortYKJzA2Cu6rA+o+AoSqKje/bLM6iHi3urE'],
  ['arrivee', 0.01152, 'eOKDEAyCfE8T6QghJLBzQgYYMtOXKjrLFojEQPAwOIG8r5KGyrmLI5l6+EHyakANCqCVeCmqCqxBmemI1IqljrqGMAoEsBrpokAIA6B+P4CIiQxI8osaFBiNGMJZAegOgWOCcBCDA5BiA8R24CygMoY+xpgkGeApiBLIqhnGuyI'],
  ['entree', 0.01348, 'GpAh/xhiKyrWJA6SKt6m/kg6DiriAO6a4iiLxQqR6BaHJLqeOwsavAnwukDvJ2TqodyiZp6SbqjGJcsgWA7tKtEggTFawJOoMegZsoXAsaByYrlFmeDkqEI7TgJKwDqxOpIIpDG25K99hA6WKwOiQWgKwDInguhgTlPuMrQkaqs'],
  ['entree', 0.01251, 'BrmhqhWD6/LaMJAI5cgkHAgCQguguQ2KigIPpMaw4YvUJEqT7AIEpgoiOCEapjKYyJmk2XQ8mEwU0tDIyEyijoKGy5m47eOIAImQp2DFzSr6OApF5JOnbXbw8eyo2QxdxgiZDrY2pc+JitEIkligLnBIrU+iiYFKiHn2vOgol8A'],
  ['entree', 0.01457, 'liAhKqQLjurYA3GLpvgXXAALKy7m6e7ahzQLpAo1+AOHpQrag4qMcHzhuDGLshqJiY0jogM4DCykMtiejqyuqIKgLMgIAtuF0QL+SkLR4Xp5agshjoCwsYUC+IOwHOxtkJ7OriE7ofuIg4yopADAijIItFL7woBzGlj8s4imf/o'],
  ['salon', 0.01135, 'EygagNGWgrJRKkqoLhveITAI+uOga0WEg1Dp64yjkYYiwaiufiyKpItogKxirgAKhZ4uoeQeKoA2mYr8+Upom0utBokgrSuAW8GQ4UsCxPwgAqSTKCSYZTIogCymlLPgi8uAB7eF6Vyw/KBijagJ0Kwr77yGe1TColwVAMRQBJg'],
  ['salon', 0.01383, 'lodQk8GSh8wQGgggIkiTBWSK/sKJIiWSM0oKK4zqAOYmhrqqatKQ4rNqoKx0CjKqgI4KqKYKMKiz3Oi48Rg6y0otluEGDjvoDsmAqUOY0akiQCsrISGUYaNSwi5ngTyBAMoqgKMTyUmMr4oCUJguksKo6zAUO1Ga9UMETeRQBI8'],
  ['repas', 0.01131, 'QKsIC4kQuJRWIIujGoTOKYkBk975iWjCsIgCmpqZgxhFpnLoNg+zJS+gwP86iJCJrMwOsMAE/9uCAQbTkhzNIRIQD7EyGY8iQ+qo7AnPBfu2+DqCOCgzKAiQ+aiqnTC2svmYM3B1mR8m0QqCJwqi14w7iywobqiDooACfwOKtIg'],
  ['repas', 0.01251, 'iOohSk8hyJNWAsqymICsiYEli43hiUoD8YAACh5IkxFmZrDyRl44ICqkwr8wl8HortyIIuhGrJOrhKaTQizdBZiUryW6EItgB++CrqjOpa8isPyiqgw7jFKQqYi6jLK0JviCNjoxEZ80yCDBpyLilqxChyoriqijyhEPfwOwJpg'],
  ['cuisine', 0.01201, 'JYooa4qqAgAcQGgCRKgpKfit0hGWptwL8syECnofpsoIQvoX45SpoIDCBO0zxoRMCoxMprpju4K6Yug2FB3kAIoIOywo0AOK+gMijTDQMDYgDXyAYAgXsQkRuIyHmyJkB8Abq2kIgIxSySqAEy6zwbYAioB6gNsh7H2eDUrjSm8'],
  ['cuisine', 0.01037, 'IgC6IwuYAgqJAGISWL89LKyoFBikIAwS7qggiziLKuhgb/hD6wD54IHQCLG6huRIyNpK5ipjpoarZslwhCz2gJ/hu24x1nNq7EKKjKiAszugDCnYYg5q4HXBqcuDoyNGI+EfMj0IhMoPyaggAiwj5bYhG9Y4gcoozg3crKzLAUg'],
  ['terrasse', 0.01163, 'QILyERmTmlhFiC5gupeJuemp6OgokUE/GIjDqBKgGrqCwzigexpzmTtCEQxGHZioGySDqaChOYodCQlK4uwolLzqAiMmRU5jW2mDgCkPgAuqsa+T9FpiWk4AiLBOjLKgCU+kNKdkWPK0XirI1rqugpgM9KyIOKiOMpJnY4IphYw'],
  ['terrasse', 0.01377, 'YC6igCEbKhlQsAso+pbMOCiRxN4xHWm4CZTviICNEGtZxhPpIk8jIA9qIssADBqBqICiAaa9qYoZ7G5aw6hIF7mLHCFDNSqLQskQIJnuDerl8WcB9Qg3n36gqboOEbioDQ6pquJ2EqsxQSjTBRAC6xio6axJWCAsp6R2Y6q4QiI'],
  ['terrasse', 0.01267, 'MIjkTGDvgqyhi6mq4AgWSKipsFpoiEosFaTv4WK0uKvuoCqKA34MiHKGuCRLOZLoy2WnmmkNrNilRgESjOtLqOs4DksPegikr6A2mwkm2BOYgpOE4EgwApSDxMq0nC5oEZOMLgjyIscwQ6AoFrjAuosJZKCKsPBvaFi7ACriCv0'],
  ['vue', 0.01171, 'uAB/oA9tbCj0z4Y5cqoipgMaSCizENOzbgrmYcyObM6SLo565ucEQMS+SfOAiSoSEzAMJAsp9+UsMG6oC6aKgjADEPPEZIEgiIkCMbB6YwqMjB9qYtABz/BWm2SDY6CaDlk5ndxgq8PBGyOZBhZpQNAkFoQazFJkgCQ6ARAqnog'],
  ['vue', 0.01046, 'uxJ/sHo8CCGovvaiaDCJs5OeQYQ7G8wiaAJoTmOdchsaLRx2muYCIug7XKJdQogYcvBckoL5pIYgLn4hCqYZkrWTEiArATgqoIHDYMNpawiMyhhMiGywytCGg0hmK4iijohqyJxYMrfpQiMagCgErIlkARVpCgcBQySyWAqszJQ'],
  ['vue', 0.01228, '4WJjuWppaqggmyWidyq7hgZKamMKjqvufgFBQYk4Ao4AqB5/0uIGZwkqCoKZULYABzgtJ8x4dOkKyowdKgSIpjmiAfOCAyGxpoArYaZIagiZGhp/aj0BI/MVI2avOvjbEtEqishLhsroGCAKKERqIgS1hxRABmQE4ymraJhMhaQ'],
  ['jardin', 0.01426, 'KuqogZouxGYsmugDpiCj8qKiqCTOGUOnEz7kE9lWEIr+hUQsKaGzWQCobabSAMuhm3xmi5EgNoEYJMZYiqSSi6wtaqKoIp2CgoBHBmE/YSoYKkySWqUIjx6SBtEGI7iKFpii6IKaG2GnY0tIgqpw7ZVpNuKAdbyCKJ4mDRAoxsI'],
  ['jardin', 0.01047, 'OiODCTo/wkDqyLECsLMw4CCMIHo6hiIFGCDl+yFnSS6dLiIsrWyqHSBCjWCZlBMki3awo0mRCYEIKiQJgoB+0Dhppkq5MiwoLkJiKIlrh6yLQpQeqihiQuuo0ONAcQobEYYjTJaoIgSzS4Bq6LhgtIGBcIOAcDgCFq92hKxIxOU'],
  ['piscine', 0.01035, 'jjWQCTjxnDAwAqpiyAgNq8hGSrAYNhhICRNiAgAiDAGoXAk40bKK7uESn5IcQ3oqfyeArrkcEaAgOXWAnOCKaHXGvAgram1kuyJq1IoCJ5CqhhC9xzKsP67vSFjZqgKLuKIrsJPYfizDQo5iuvSdK4/oIpuKAKIhKOKikroqISo'],
  ['piscine', 0.01137, 'g7WJqCrxHbIAFopCikkdz+lHKjqQtlhCOaNHIogwipSkWCmKkqqNuJCQi6KZZ3yqeIMCqvFMmToyebbpCKyOeUXE7gijQjFg4CuuyOqbpiRgpow50qOM/yrPAEjIi8cIsuEr8oIccSzLC5xkO6KJAzrs85rjCrYlLL6owgYDCC8'],
  ['jacuzzi', 0.01103, 'CCDEBLIhQpmojg5IylstnKoxArBBJwFJIRAo4SLPGjEK25ZB2BOt3jQaRx5oZrijKHaLT3EbkSmvQ7loI5BnYgqKeGMarjFsbLBGAI+BkoCrsIb8pAoqibBLllDBg1CHKCQzpcecL3HPIOo6oPCKejvQfLpOgiosobND0AKa4Sw'],
  ['jacuzzi', 0.01572, 'gIiGiKggEAD5qN5Jwk8tqOoxwTRMYqFUIYJoKYCKVDEmxCAh2Napw7aSkp5JKC4jomfOPjoFEgpLu6xifMhnTACreKdTzyBiYPREYDq6AQEDIx7uhiyCAW4+Z2jBJkIDqkMzpOragmDQeqo+fOgiMk8fbKJIEnqJoroFyhALBHk'],
  ['jacuzzi', 0.0148, 'KOjkJDLCFtmCoixhyFqoSf61gjxJgyBKUcAroULYk3AqxoJUklOsg3EQYo9DdCzjQnSDTnkSQo7uQylauuhjIrqqcWOecmEMrrpKksiJiUIrNS72ACgKAFpTkiDligakKRdwoaaejiSiZgKqRvjOaO/SeugLq66ruKtrkCMqhm4'],
  ['chambre', 0.00984, 'MAQiyMGSqpLeEEKLYoySArujqCq1KyGQiz6s93Q6hgSSDCzlYYogsrBsoIuqbAmKhJso3yDXIqHjGt2jqEuyihM5hCHF/uMGDysciAOU1y9wg9aCrDLKdeqpKiomCga6o/jsEnPpqaqA6CCC7Kcangm/73iYLhiIEhyorDjN2Rc'],
  ['chambre', 0.01319, 'joBg0tHUioveFhKvc6ySIDir7qolbgGKp6osg4K65DCghGnxRdww97isgguubIyCYJOJz+QWKogiGtwzqEoqoxK+hYHVosKWnqOZiCsGwS0AC4gTgTftcSipICiwKCioj+rIGnfh6axIimoQ7IKOiAAv33qSS1jay9wgPYCMyhs'],
  ['bain', 0.01201, 'wuBQ8jC4KiPvqahoKoSpnLrjgrIis/2A7SJo1vYcmu6ZEMIU9QCKaIDCV1Es64t6qaOwSG6SUiCUu+iqEk6zKoKivp4v64YBoScceNDSpCE7KWmtXnrCOAj7cxIYy1iLv4Br6DgqCAibMK/gfCqSbDvCYaaoC66JgD8JzmmEYGI'],
  ['bain', 0.01306, 'rOgVooqwgoaPODw+mGCJybyCgiSoZs0K+IBslqMfkL4CFIqBwWSMoCbKF51uw4I6wQJsLTumlqCiK8yzGFyrIhgIrgwOk8YEqKuYeavQJSkyLGzsCwEXeBksck/Zi1ADI4AjqTCNnE0CeKqofOHqKarBKKCKE46J+WoIrnEICk8'],
  ['bain', 0.01036, '/QiAIjoHqJC7pbrrqmVCqoiAEOIKIIkJ7CKoivcLWb4oL5YQ+XYKiaGoJxwpyIYw6AGqKWIHlSPoM6qjiEBzOIuLyJyvy9IhcQooYoslQ5EzaEXNL4EqOKgoawrZihAbvoFHAS2pCABesQg+rKGDCLKCXMjrh4iIkPAYojqEIAY'],
  ['bureau', 0.01127, 'ZSqoHogCONELdLu4DILGiAqGg9ztIUjgsEwPjKLaGiZUqjPsOEsABKumos8q2oCEJokvqYTL5oaKnEKG4JiNABKQ26Eg0KKAKs4mOZrlVgfg8jbreCUjUKKprSOiFHCmofkYqjZIiEty2eUIFFqLssA6Dj6MfiHPwIViZiYigwI'],
  ['detail', 0.01149, 'Dgi8ygMJgnCwwYeGGah4BxIgYYRLiAsyyK8HeSrm9AAzP+AKaEEIihAiIAQB4Cy7fhDaCBwyFkoApmc6ouSVIoBCixNyCYKLAS+gw1Z9b1KfgqwJIJqNlyYzSKQOdpIw/HMFQIzyMkYB6AD6AwuhoHeWHOAj4XIoTuaYVIOquoQ'],
  ['detail', 0.01209, 'ir4L4KMZinixkCb5GrJqA4ZOGIFM+AsotqKlPKcDKkJ8rtSYcaGCAEISsKA1MYgOvuWBCp8yglMmClcjgbQkAcgG4zCxCL7OCCq+0h94a4DYmAhcYosp0jfwKMOKohQ0gnBm0Buyb5ADIAjsQAikG7DWUSqyhCIqjuWYAJvjuog'],
  ['detail', 0.01376, 'DpmuwZOhojKyopfqCouzAxYqeIhAKEbq1o/kegvupnK6wAaMSoCiGpDKkCKMKYi2bmTYqNSItFNYFReguvdF4oMupYABAKSLCGrmg1p8XBxZkuzWoLsNkjKmAqhPIJLg6kAVGsPkOFFINdIIjAAoOBRnj5rjNm7iL+RLgJMLo9A'],
  ['detail', 0.0135, 'BGJR09C8JxozIkOBYgQzYgu4aDJuhQQhAbJu8YaRsmZKayRBjLAGouS0jILLJLGqqozpABbIAHfIKkPyGrQEiAKYkSYe9KiWobj2dthlJtSTAiYghuuAGiKqbugQaGoAiCJhVArJk5gp4WmaOhCGalheSGmAktiqG8NCJygwayQ'],
  ['document', 0.01288, 'JFTGA8DxAjdiYLFQkP2DAhKizZDavJKK/wyIikIL7IjqLdpLiDnyjYKQcma27giGWKpynqwCDmAs8CCCYAdJKAoIsBKuC0Cwt1iiyqgQTwWI0pUzIsgaiyUpaeiOoogJmCrAYk8iIrjmgqQdKziYgoqp4oAIpMgFgWOI47KFLGM'],
  ['document', 0.01058, '4FTbKqqhEKLzTKSACu6yoxKiKSTegiM9oDqV7GCe6KbqPtFjiLGQjciiImSFqzMXEjJgGoyCUHhO+iO8IAaBKAgihAKIADCqI0gwzg5hH9WKk8UKC5oMiPI4bsEIIpmrACrwCB4oO2LMyISuKUQIZpOCrFZogegoJvbKx+hAMSQ'],
  ['document', 0.01306, 'wUo7YwMEDIA0aJSuicCDqlA6YATLGqfoTgwQueggL0kqDooA7ukUDyCuhhC6J3oiSgqiit7QAgSMxncKsMbBPQkCZsKwQAEsgTooi4gDq9oYmwQz7NcKz8pAi6E6MJosJHrpa52vixga6WXhaRI7hoS6LleywUK0JISJFpiMALA'],
  ['personne', 0.01176, '6BJCKENP6KAwoOicACArJ5eALAaeuCM07AuwSqJpYKS9vKkKj+GGkgCqoKK6KmgiOyjiCi6KCCLJ4mYCIoQhAkVC6CKqHKGcBGoJC6lCuwS1CrCjTMII0PGCi1cKYtuAgHihpIxqiwBu6IOK0iKIAgKiQUa4CKiqJOXIgeiAKwU'],
  ['personne', 0.01058, 'UwgeqCe88uU6o7iYAHtr2xO5GoGTMwMs0rLifIYlZiZKTIAiDT2VAjwLjAKojoBBqhCKXNPjcqD0wH4g6GfpvsAhkC767MrPiEE/S4Bxr67KGyM+LwMCAfL2SxKCCJjQgmYohNAIOwRo6K6LyBmOAqdGSROOJNCCIoQOq+6gDZQ'],
  ['vitre', 0.01223, '24qMYC0ieTq4qlSgeEAdJCwaxAD2nuO2foQoG8mAPoDAAS76NpomaM8pKroEjcYQAApBpKe8/+AoOT4JIk6MRSGuGuHFYCKIhYH6MLAvoDgILopoSYiC7qkIzWA/b/DoK62NmyFCIzjsD3uEIBN5koko9vCRTGMlZWh54CIKz8I'],
  ['vitre', 0.0128, 'zysqRjgC5DqYuNTQG4SZKA+vBQEkqP6AaIh5nyFWMsgFoAg4gBCqYw8hS3CE2Ktm8oqE1FO+6GogrKAkQSgegjSQHpUW7CrDNATgqsM8oDHIqMRpE67lwYU6gSKoaQIuACGsCwyjggFos6kmvZhkynHB5KJpDmasAAr5wbgODsQ'],
  ['large', 0.01162, 'yEhuKilAaatpQOHCAIGAxQhbKz6TrvIAuzUIT612g5CFsSzqaqtmJyypqIDBCLIANOoBJ7oig8nigCCGLW2uOiY4hInoDjEi9Iv8uTTTyO80D/YjXCjpdqwuOCI6vqr6t8mei3COgTia6AwCuDImmkGwgiGJowbXRKwIMugKjaQ'],
];
let vecteurs = null, modele = null;
export function decoderReperes() {
  return vecteurs ||= REPERES.map(([cle, echelle, b]) => {
    const o = atob(b + '='), v = new Float32Array(512);
    for (let j = 0; j < 512; j++) { const c = (o.charCodeAt(j >> 2) >> ((j & 3) * 2)) & 3; v[j] = (c & 2 ? 1 : -1) * (c & 1 ? 3 : 1) * echelle; }
    return { cle, v };
  });
}
/** Vecteur d'image normalisé -> note par catégorie (environ -3 à 15 ; au-dessus de 5, la reconnaissance est fiable). */
export function noter(image) {
  const n = {};
  for (const { cle, v } of decoderReperes()) { let s = 0; for (let j = 0; j < 512; j++) s += v[j] * image[j]; n[cle] = Math.max(n[cle] ?? -99, s * 100); }
  return n;
}
export function preparerVision(surProgres) {
  return modele ||= (async () => {
    const T = await import(PAQUET), progress_callback = e => { if (e.status === 'progress' && e.total > 1e6) surProgres?.(e.loaded / e.total); };
    const [traiter, voir] = await Promise.all([T.AutoImageProcessor.from_pretrained(MODELE), T.CLIPVisionModelWithProjection.from_pretrained(MODELE, { dtype: 'q4', device: 'wasm', progress_callback })]);
    return { T, traiter, voir };
  })().catch(e => { modele = null; throw e; });
}
export async function regarder(photo) {
  const { T, traiter, voir } = await preparerVision(), { image_embeds: e } = await voir(await traiter(await T.RawImage.fromBlob(photo)));
  const v = Float32Array.from(e.data), l = Math.hypot(...v); for (let i = 0; i < v.length; i++) v[i] /= l;
  return { vecteur: v, notes: noter(v) };
}
