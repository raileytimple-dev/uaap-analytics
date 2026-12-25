# UAAP Seasons 80–89: every player's year (no Season 83)

Generated December 24, 2026; updated December 26, 2026 (Season 81 rookies). The full list, one row per player-season, is
[`uaap-s80-s89-player-years.csv`](uaap-s80-s89-player-years.csv) (season, team, name, id, status, year, basis).

## How the year is worked out

- **Freshman, Sophomore, Junior, Senior** are the 1st, 2nd, 3rd and 4th UAAP year; a 5th or 6th year shows as
  "Senior (5th year)". The year counts every season from the player's debut, including seasons he sat out
  (transfer residency, injury, Team B), and skips Season 83, which was not held. Checked against the
  listed years: this rule fits 224 of 225 cases where a player is listed in two seasons.
- The debut comes from a listed year in any season (team rosters and player profiles), a Rookie of the Year
  award, a confirmed or reviewed rookie (`rookie_candidates` in Season 82, `data/uaap_rookie_review.json`), or a
  sourced year in `data/uaap_documented_years.json` (Seasons 80–82).
  One listed year fixes the player's whole career.
- **One-and-done** and **Two-and-through** cannot be worked out from appearances; only documented cases are
  shown (graduate transfers and players with a set eligibility limit).
- **Unknown**: no listed year and no rookie evidence anywhere in the player's career. The CSV gives his
  minimum year ("2+" = at least 2nd year), counted from his first recorded season. Nothing before Season 80
  is on file, so a first recorded season is not a debut.

## Counts

| Season | Freshman | Sophomore | Junior | Senior | One-and-done | Two-and-through | Unknown | Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 80 | 9 | 3 | 0 | 0 | 0 | 0 | 113 | 125 |
| 81 | 32 | 9 | 2 | 0 | 0 | 0 | 81 | 124 |
| 82 | 29 | 20 | 9 | 2 | 2 | 0 | 66 | 128 |
| 84 | 55 | 24 | 18 | 15 | 0 | 2 | 16 | 130 |
| 85 | 14 | 39 | 19 | 17 | 1 | 2 | 35 | 127 |
| 86 | 19 | 15 | 28 | 21 | 0 | 0 | 46 | 129 |
| 87 | 19 | 14 | 16 | 28 | 2 | 1 | 45 | 125 |
| 88 | 21 | 14 | 17 | 36 | 4 | 2 | 33 | 127 |
| 89 | 38 | 22 | 21 | 37 | 5 | 4 | 4 | 131 |

## Season 81 rookies (December 26, 2026)

Season 81 has every box score, so its newcomers were checked one by one: a Season 81 player who did not play in
Season 80 is only a rookie if a source calls him one (straight from high school, no college or senior-league games
before). 32 are documented in `data/uaap_documented_years.json` with the source for each; the Rookie of the Year race
and the R badge use them.

- **Rookies (32):** ADMU Kouame (official ROY), Belangel, Daves; ADU Lastimosa, Vince and Wilfrey Magbuhos, Colonia,
  Mojica, Catapusan, Macion; DLSU Bates, Joaqui Manuel, Miggy Corteza, Encho Serrano; FEU L-Jay Gonzales, Jopia; NU
  Clemente (redshirted Season 80), Dave Ildefonso, Galinato, Malonzo; UE Sobrevega, Antiporda; UP Gozum, Spencer; UST
  Cansino, Ando, Bataller, Marcos, Lagumen, Agustin, Consejo, Mahinay.
- **Not rookies:** Akhuetie (from Perpetual, NCAA), JD Tungcab (Adamson), Will Navarro (San Beda, rookie year in NCAA
  Season 91), Troy Rike (Wake Forest), Ken Zamora (Arellano), Shaun Ildefonso (Ateneo, residency), Renzo Subido and
  Embons Bonleon (back from Season 79), Adrian Wong (3rd year), JV Gallego, Meds Salim and Joshua Sinclair
  (returnees), Mark Dyke (returning).
- **Still to research:** Ivan Maata (ADU), Taane Samuel (DLSU), Carl Brian Lacap, Allan Beltran, Ric Gallardo, Jason
  Strait, Leo Guion (UE), David Murrell, Dominic Longa, John Espanola (UP). Maata, Samuel, Lacap, Beltran and Murrell
  are on Dugout's Season 81 "rookies to watch" lists, and Gallardo is a SPIN "newcomer", but that list also names the
  transferee Zamora, so it is not enough on its own. Colonia, Maata and Beltran are listed 2nd year in Season 84
  although they played in Season 81.
- **Possible same players (not linked):** DLSU "Florencio Serrano" (Season 81, #18) and "Enco Serrano" (Season 82, #2);
  UST "Garmy Mahinay" (Season 81, #26) and NU "Germy Mahinay" (Seasons 84-85, #26).

## Documented One-and-done and Two-and-through

- Season 82: Jamie Malonzo (DLSU), One-and-done
- Season 82: Keys Meeker (DLSU), One-and-done
- Season 84: Schonny Winston (DLSU), Two-and-through
- Season 84: Zavier Lucero (UP), Two-and-through
- Season 85: Schonny Winston (DLSU), Two-and-through
- Season 85: Luis Villegas (UE), One-and-done
- Season 85: Zavier Lucero (UP), Two-and-through
- Season 87: Lian Ramiro (DLSU), One-and-done
- Season 87: John Abate (UE), Two-and-through
- Season 87: Quentin Millora-Brown (UP), One-and-done
- Season 88: Dominic Escobar (ADMU), One-and-done
- Season 88: Jaden Lazo (ADMU), One-and-done
- Season 88: Kymani Ladi (ADMU), One-and-done
- Season 88: Drayton Caoile (UE), One-and-done
- Season 88: John Abate (UE), Two-and-through
- Season 88: Francis Nnoruka (UP), Two-and-through
- Season 89: EJ Kapihe (ADMU), One-and-done
- Season 89: Travis Roberts (ADMU), One-and-done
- Season 89: Colby Vazquez (UE), One-and-done
- Season 89: Arvie Jay Poyos (UP), Two-and-through
- Season 89: Elliot Carl Dimaculangan (UP), Two-and-through
- Season 89: Francis Nnoruka (UP), Two-and-through
- Season 89: James Payosing (UP), Two-and-through
- Season 89: Donovan Tyler Sevilla (UST), One-and-done
- Season 89: Landyn Keola Jumawan (UST), One-and-done

Malonzo and Meeker were two of La Salle's three Season 82 one-and-dones
([Tiebreaker Times](https://tiebreakertimes.com.ph/tbt/la-salle-gets-three-one-dones-uaap-season-82/155338));
the third, James Laput, has no Season 82 box-score rows. Brandon Bates is not one-and-done: he played Seasons 81
and 82 ([Tiebreaker Times](https://tiebreakertimes.com.ph/tbt/brandon-bates-leaves-la-salle-re-signs-with-nbl1s-sutherland/232165)), so he is a Freshman in Season 81 and a Sophomore in Season 82.
No other One-and-done or Two-and-through player is documented for Seasons 80–82.


## To research: sources disagree

Each player's listed year does not fit his appearances. One of them is wrong (a roster's year, the rookie
evidence, or the player link). A source with his debut season settles it.

| Player | Seasons recorded | Evidence |
| --- | --- | --- |
| Kurt Alfors Lojera | 80, 82, 84 | listed 3rd year in Season 84 (debut 81) |
| Leon Alfonzo Lorenzana | 80, 82, 84 | listed 3rd year in Season 84 (debut 81) |
| Allan Mari Beltran | 81, 82, 84, 85 | listed 2nd year in Season 84 (debut 82) |
| Ivan Jay Maata | 81, 84 | listed 2nd year in Season 84 (debut 82) |
| Jed Cedrick Colonia | 81, 84, 85, 86 | listed 2nd year in Season 84 (debut 82) |
| Vince Peldeo "Deo" Cuajao | 82, 84 | listed 3rd year in Season 84 (debut 81); confirmed Season 82 rookie (high_school) (debut 82) |
| Francis Gabriel Escandor | 82, 84, 85, 86 | confirmed Season 82 rookie (high_school) (debut 82); listed 1st year in Season 84 (debut 84) |
| Kingsley Onyedikachi Ududo | 87, 89 | listed 1st year in Season 87 (debut 87); listed 2nd year in Season 89 (debut 88) |
| Michael Asoro | 87, 89 | listed 2nd year in Season 89 (debut 88) |
| Mark Samuel Reyes | 87, 89 | listed 2nd year in Season 89 (debut 88) |
| Mo Diassana | 87, 89 | listed 2nd year in Season 89 (debut 88) |
| Juancho Miguel Palanca | 88, 89 | listed 1st year in Season 89 (debut 89) |

## To research: debut season unknown (267 players)

What settles each: the player's rookie season, or his year level in any one season (a roster or article).
Grouped by first recorded season.

**First recorded Season 80** (87): Aaron Black (ADMU; S80, S81); Abu Tratter (DLSU; S80); Alec Stockton (FEU; S80, S81, S82); Alejandrino Inigo (FEU; S80, S81); Aljun Melecio (DLSU; S80, S81, S82); Allen Trinidad (FEU; S80); Alvin Pasaol (UE; S80, S81); Andrei Caracut (DLSU; S80, S81, S82); Andrew Harris (UP; S80); Antonio Asistio (ADMU; S80, S81); Barkley Ebona (FEU; S80, S81, S82); Ben Mbala (DLSU; S80); Brent Paraiso (DLSU/UST; S80, S82); Carlos Escalambre (UST; S80); Chiz Ikeh (ADMU; S80); Chris Conner (UE; S80, S81, S82); Christian Gonzales (DLSU; S80); Christopher Vito (UP; S80, S81); Clark Derige (UE; S80); Cristian Garcia (UST; S80); Dawn Ochea (ADU; S80); Dean Marvin Lee (UST; S80, S81); Diego Dario (UP; S80, S81); Felix Jaboneta (UP; S80, S81, S82); Gabrielle Capacio (DLSU; S80, S81); Godwin Kwawukumey (UST; S80); Hubert Cani (FEU; S80, S81, S82); Ibrahim Ouattara (UP; S80); Isaac Go (ADMU; S80, S81, S82); Jarrell Lim (UP; S80, S81); Jason Varilla (UE; S80, S81); Jasper Parker (FEU; S80, S81); Javi Gomez de Liano (UP; S80, S81, S82); Jeepy Faundo (UST; S80); Jerie Pingoy (ADU; S80, S81); Jerrick Ahanmisi (ADU; S80, S81, S82); Jerson Prado (UP; S80, S81, S82); Jon Macasaet (UST; S80); Jonathan Espeleta (ADU; S80, S81); Jordan Sta Ana (UST; S80); Jorem Soriano (UST; S80); Jose Carlos Cullar (UE; S80, S81); Jose Go (DLSU; S80, S81); Jun Manzo (UP; S80, S81, S82); Justin Arana (UST; S80); Keith Zaldivar (ADU; S80, S81); Ken Tuffin (FEU; S80, S81, S82); Kirell Montalbo (DLSU; S80, S81); Kris Porter (ADMU; S80); Kristian Bernardo (ADU; S80, S81, S82); Kyles Lao (UP; S80); Leo Frias (ADU; S80); Leonard Santillan (DLSU; S80, S81); Mark Maloles (UE; S80, S81); Mark Olayon (UE; S80); Marvin Romero (UST; S80); Matthew Nieto (ADMU; S80, S81); Michael Nieto (ADMU; S80, S81); Nick Abanto (UE; S80, S82); Paolo Romero (UP; S80); Papi Sarr (ADU; S80, S81); Paul Desiderio (UP; S80, S81); Phillip Manalang (UE; S80, S81, S82); Prince Orizu (FEU; S80, S81); Ralph Chua (ADU; S80); Ramil Tero (DLSU; S80); Rasleigh Rivero (DLSU; S80); Regie Basibas (UST; S80); Rey Mark Acuno (UE; S80, S81); Richard Escoto (FEU; S80, S81); Riq Caunan (UST; S80, S81, S82); Robbie Manalang (ADU; S80); Robert Ricafort (UP; S80); Ron Dennison (FEU; S80); Ronnel Ramirez (FEU; S80, S81); Sean Manganti (ADU; S80, S81); Simon Camacho (ADU; S80, S81, S82); Steve Akomo (UST; S80); Terrence Mustre (ADU; S80); Thirdy Ravena (ADMU; S80, S81, S82); Tyler Tio (ADMU; S80, S81, S82, S84); Tyrus Hill (ADU/DLSU; S80, S82); Vince Tolentino (ADMU; S80); Wendell Comboy (FEU; S80, S81, S82); Wendell De Guzman (UST; S80); Wilson Bartolome (UE; S80, S81); Zach Huang (UST; S80, S81, S82).

**First recorded Season 81** (42): Adrian Wong (ADMU; S81, S82); Arvin Tolentino (FEU; S81); Bright Akhuetie (UP; S81, S82); Carl Brian Lacap (UE; S81); Clifford Jopia (FEU; S81); Conrad Catapusan (ADU; S81); Dave Wilson Yu (NU; S81); David Murrell (UP; S81, S82); Dominic Longa (UP; S81); Egie Mojica (ADU; S81, S82); Florencio Serrano (DLSU; S81); Frederick Tungcab (UP; S81); Garmy Mahinay (UST; S81); Ira Bataller (UST; S81, S82); JV Gallego (NU; S81, S82); Jan Gabriel Sobrevega (UE; S81); Jason Strait (UE; S81); Jess Diputado (NU; S81); John Espanola (UP; S81); John Kenneth Zamora (UST; S81); Joseph Nunag (FEU; S81, S82); Joshua Marcos (UST; S81); Joshua Sinclair (NU; S81); Kimlee Bayquin (FEU; S81, S82); Leo Guion (UE; S81); Mario Bonleon II (UST; S81); Mark Dyke (DLSU; S81); Matthew Aquino (NU; S81); Michael Macion (ADU; S81); Miguel Corteza (DLSU; S81); Mohammad Al-Yousouf Salim (NU; S81); Nath Consejo (UST; S81, S82); Reggie Morido (NU; S81); Renzo Subido (UST; S81, S82); Ric Gallardo (UE; S81); Shannon Gagate (UE; S81); Taane Te Kira Samuel (DLSU; S81); Tobi Bryan Agustin (UST; S81); Troy Rike (NU; S81); Wilfrey Magbuhos (ADU; S81, S85); Will Gozum (UP; S81, S82); Will Navarro (ADMU; S81, S82).

**First recorded Season 82** (30): Aaron Flowers (ADU; S82, S85); Alex Diakhite (UE; S82); Chami Diputado (NU; S82); Chino Mosqueda (NU; S82); Enco Serrano (DLSU; S82); JL Capulong (ADU; S82); James Pado (DLSU; S82); Jan Natividad (UE; S82); Jason Mari Lorenzo Credo (ADMU; S82, S86); Jaydee Tungcab (UP; S82); Jayvie Mantilla (UP; S82); Jed Mendoza (UE; S82); John Apacible (UE; S82); John Gob (UP; S82); Jordan Bartlett (DLSU; S82); Kobe Camacho (UE; S82); Kobe Paras (UP; S82); Matt Nieto (ADMU; S82); Mike Nieto (ADMU; S82); Pat Maagdenberg (ADMU; S82); Patrick Kamdem Tchuente (FEU; S82, S85); Pio Longa (UP; S82); Rey Bienes (FEU; S82); Rey Suerte (UE; S82); Rhenz Abando (UST; S82); Soulémane Chabi Yo (UST; S82); Troy Mallillin (ADMU; S82); Tzaddy Rangel (NU; S82); Val Chauca (ADU; S82); Virlou Orquez (ADU; S82).

**First recorded Season 84** (10): Clint Escamis (UE; S84); Don Ivan Chan (UE; S84); Jann Piolo Cruz (UE; S84); Jason Li (FEU; S84); Jeric Villanueva (UE; S84); Juan Miguel Tulabut (UE; S84, S85, S86); Miguel Jose “Migs” Pascual (UE; S84); Rafael Pangilinan (UST; S84); Ryzel Guillan Abatayo (UE; S84, S85, S86); Theo Joshua Flores (NU; S84).

**First recorded Season 85** (30): Aaron James Buensalida (DLSU; S85); Adama Faye (UST; S85, S86); Aeron Marvin Bagunu (FEU; S85, S86, S87, S88); Anfernee Zachary “Penny” Estacio (DLSU; S85); Calvin Payawal (UE; S85); Cyril Rey Gonzales (UP; S85, S86); Daylan Andrews (UP; S85); Franzl Jacob Lao (ADMU; S85); Henry Galinato Jr. (UP; S85); Inand Val Fornilos (ADMU; S85); Isaiah Miguel Blanco (DLSU; S85); Ivan Lazarte (UST; S85, S86); Joachim Eddie "Echo" Laure (UST; S85, S86, S87, S88); Jose Antonio “Anton” Quitevis (ADMU; S85, S86, S87); Josiah King "Josh" Alcantara (UE; S85, S86); Juan Carlos Fetalvero (ADMU; S85); Kainoa Bryson “Kai” Ballungay (ADMU; S85, S86); Kendall Xavier Valentin (UST; S85); Kenji Trey Duremdes (UST; S85, S86); Kevin Kendrick C. Guibao (FEU; S85); Kyle Bradley Ong (ADMU; S85, S87, S88); Kylle Matthew Magdangal (UST; S85, S86); Matthew Jeremy "MJ" Langit (UE; S85, S86); Menard Songcuya (FEU; S85); Miguel Cedrickh Ona (FEU; S85, S86, S87, S88); Omar John (NU; S85, S86, S88); Paul Aaron Matthew Garcia (ADMU; S85); Recaredo Calimag Jr. (UST; S85); Sean Aldous Torculas (UP; S85, S86, S87); Vincent Raymund Escobido II (UST; S85).

**First recorded Season 86** (29): Bevir Ivanne Calum (UST; S86, S87, S88); Bobby Mark Parks (NU; S86, S87, S88); Devin Elijah Fikes (UE; S86, S87); Drex delos Reyes (NU; S86); EJ Gollena (DLSU; S86, S87, S88); Eli Ramos (ADU; S86, S87); Ethan Galang (UE; S86, S87); Gjerard Wilson (UE; S86, S87); Isaiah Phillips (DLSU; S86, S87); Jack Cruz-Dumont (UE; S86, S87); Jared Brown (ADMU; S86); Joemakio Gulapa (NU; S86); John Matthew Manalang (UE; S86); Jonnel Policarpio (DLSU; S86); Joseph Obasa (ADMU; S86); Keian Cedric Spandonis (UE; S86, S87); Leobert Andrew "LA" Casinillo (NU; S86); Leyton Buenaventura (FEU; S86); Mark Gil Belmonte (UP; S86, S87, S88); Mark Joseph Cabero (UE; S86, S88); Mouhamed Faty (FEU; S86); Prudencio Adrian "Thirdy" Esmena III (UST; S86); Raffy Celis (ADMU; S86); Ray Allen Maglupay (UE; S86); Renzo Competente (FEU; S86); Saentis James "SJ" Moore (UST; S86); Vincent Gabriel Ventulan (UST; S86); Vincent Joshua David (DLSU; S86, S87); Zscherbiak Beato (FEU; S86).

**First recorded Season 87** (24): Adam Roy Dela Cruz (ADMU; S87); Alexander Konov (DLSU; S87); Austin Ronzone (ADU; S87, S88); Ayodeji Victor Balogun (ADMU; S87); Carl Alexander (ADU; S87); Chase Lane (UST; S87); Denzil Walker (UP; S87); Edmund dela Cruz (NU; S87, S88); Ethan Alian (DLSU; S87); Femi Edu (ADMU; S87); Flever Dignadice (ADU; S87); Gelo Santiago (NU; S87, S88); Geremy Robinson (UST; S87); Jayden Jones (FEU; S87, S88); Justin Allen Ignacio (ADU; S87); Leeland Estacio (UST; S87, S88); Matthew Rubico (DLSU; S87); Mouhamed Tounkara (UST; S87); Nicholas "Nick" Duque (FEU; S87); Nicolo "Nico" Mulingtapang (UE; S87, S88); Reynaldo “Thirdy” Malaga III (UE; S87, S88); Rommo Finney (UE; S87); Ronjie Go (UE; S87); Zain Mahmood (UST; S87).

**First recorded Season 88** (15): CJ Amos (FEU; S88); Cade Ronzone (ADU; S88); Denzel Dagdag (DLSU; S88); Divine Adili (ADMU; S88); Dylan Despi (UE; S88); Jax Distrito (UE; S88); Jolo Navarro (NU; S88); Joshua Coronel (UP; S88); Lars Fjellvang (ADMU; S88); Liam Salangsang (FEU; S88); Lorenzo Bangco (UST; S88); Neil Owens (FEU; S88); Reymark Rosete (UE; S88); Rhyle Melencio (DLSU; S88); Romeo Ebdane III (ADMU; S88).
