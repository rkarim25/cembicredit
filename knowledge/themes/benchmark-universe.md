# Benchmark universe: EMBI and CEMBI, CEEMEA first

The funds are benchmarked to J.P. Morgan EMBI Global Diversified (hard-currency sovereign and quasi-sovereign) and CEMBI Broad Diversified (hard-currency corporate). The desk's core region is CEEMEA. This page maps the benchmarks to the knowledge base so every index name has a home. Index weights change monthly and are not public data: the figures the runs should quote come from the J.P. Morgan monthly index report or Bloomberg (`[BBG: JPEIGLBL Index / country weight]`), captured by Reza. Weights are therefore held on each sovereign or issuer page's dated facts log, never here.

Method notes: `frameworks/index-mechanics.md`. Data: `sovereigns.html` (official data for every sovereign below), `comps.html` (corporate peers), `themes/macro-monitor.md`, `themes/corporate-monitor.md`.

## EMBI Global Diversified, CEEMEA constituents

Grouped by how the desk trades them. "Page" links to the sovereign knowledge page; every one of these has a data record and a dashboard row.

### Investment grade (large weights, spread product traded against US credit and GCC peers)

| Sovereign | Rating band | Page | What matters |
|---|---|---|---|
| Saudi Arabia | A | [page](../sovereigns/saudi-arabia.md) | Fiscal breakeven oil price, PIF and quasi-sovereign supply (Aramco, PIF, SEC), Vision 2030 capex, GRE issuance crowding the sovereign |
| UAE (Abu Dhabi, Dubai, Sharjah; quasi: Mubadala, ADNOC, DP World) | AA to BBB | [page](../sovereigns/uae.md) | Abu Dhabi is the anchor; Dubai's GRE debt and real-estate cycle; Sharjah's deficits; emirate-level pages when needed |
| Qatar | AA | [page](../sovereigns/qatar.md) | LNG expansion (North Field), hydrocarbon revenue, QIA, low supply |
| Kuwait | A+ | [page](../sovereigns/kuwait.md) | Debt law, drawdown of the General Reserve Fund, oil dependence, rare issuance |
| Israel | A | [page](../sovereigns/israel.md) | War-related fiscal expansion, rating pressure, shekel, US support; largest non-GCC IG weight |
| Kazakhstan | BBB | [page](../sovereigns/kazakhstan.md) | Oil and the National Fund, tenge, Russia exposure, quasi-sovereigns (KazMunayGas, KMG, Development Bank) |
| Poland, Hungary, Romania | A to BBB- | [Poland](../sovereigns/poland.md), [Hungary](../sovereigns/hungary.md), [Romania](../sovereigns/romania.md) | EU funds, fiscal slippage (Romania's deficit), rating trajectory, euro issuance versus USD |
| Oman | BB+ to BBB- | [page](../sovereigns/oman.md) | Debt reduction with oil above breakeven, rising-star trade, Oman Investment Authority |
| Morocco | BB+ | [page](../sovereigns/morocco.md) | IMF FCL, phosphates, tourism, drought |

### High yield and crossover (the HY CEEMEA core; 34 pages)

Turkey, South Africa, Egypt, Nigeria, Ghana, Kenya, Côte d'Ivoire, Senegal, Angola, Ukraine, Serbia, Bahrain, Jordan, Iraq, Uzbekistan, Azerbaijan, Georgia, Armenia, Gabon, Cameroon, Ethiopia, Zambia, Mozambique, Tunisia, Benin, Rwanda, North Macedonia, Albania, Montenegro, Namibia, Tajikistan, Pakistan (EMBI, South Asia), Lebanon (in default). Pages: `sovereigns/_universe.md`. Each has a report (`reports/<country>-sovereign-credit.md`) refreshed by rotation.

### Quasi-sovereigns in EMBI (not CEMBI)

State-owned issuers with explicit or implicit support sit in EMBI by index rule when the state owns a majority. CEEMEA examples: Saudi Aramco, PIF, SEC, Mubadala, ADNOC, DP World, QatarEnergy, KazMunayGas, Eskom (guaranteed bonds), Transnet, Ukrenergo, Naftogaz, Türkiye Wealth Fund entities, Ziraat and Vakıf (bank quasi-sovereigns are in EMBI only when majority state-owned; check the index classification per bond). These get issuer pages under `issuers/` and are analysed with `frameworks/em-corporate-credit.md` section on quasi-sovereigns plus the sovereign page.

## CEMBI Broad Diversified, CEEMEA

The corporate universe lives in `database/issuers/*.json` (400 issuers today: 251 corporates, 149 banks; 396 CC/Filings-verified models, 4 Excluded pending fuller disclosures, 0 Legacy) and on the screener. The table by region and sector with the latest stored quotes is `themes/corporate-monitor.md`. Sector method notes: `frameworks/ceemea-sector-primers.md`; banks: `frameworks/em-bank-credit.md`.

| CEEMEA country | Where CEMBI weight sits | Issuers covered (examples) |
|---|---|---|
| Turkey | Banks (senior and Tier 2), conglomerates, utilities, airlines, consumer | Pegasus, Zorlu Enerji, Turkish banks |
| UAE | Banks, real estate, GREs not in EMBI, aviation, ports | Emaar, DAE, banks |
| Saudi Arabia | Banks (Tier 1 sukuk), petrochemicals, utilities | SABIC, banks |
| Qatar, Kuwait, Bahrain, Oman | Banks, telecoms, real estate | banks, Ooredoo, Omantel |
| South Africa | Banks, mining, telecoms, retail | Sasol, MTN, banks |
| Nigeria | Banks, oil refining and fertiliser, telecoms | Dangote Refinery, Dangote Fertiliser, banks |
| Ghana, Kenya, Zambia, Angola | Oil, banks, mining | Tullow, Pearl (Iraq), Kosmos |
| Ukraine | Steel, agriculture, utilities, rail | Metinvest, MHP, DTEK, Ukraine Rail |
| Israel | Banks, technology, real estate | Teva (pharma), banks |
| Kazakhstan, Georgia, Armenia, Azerbaijan, Uzbekistan | Banks, oil and mining, utilities | KMG, Georgian banks, Uzbek banks |
| CEE (Poland, Hungary, Czech, Romania) | Banks, utilities, telecoms (much of it euro-denominated, outside CEMBI's USD universe) | OTP, PKO, PGE |
| Iraq, Jordan, Egypt, Morocco, Tunisia | Oil, banks, telecoms, chemicals | Pearl Petroleum, OCP, banks |

## CEMBI CEEMEA coverage today and gaps

Covered in `database/issuers` (26-Dec-26, 368 issuers — 364 verified CC/Filings): Turkey 48 (incl. TEB [Türk Ekonomi Bankası], Sampa Otomotiv [Filings-Full], Vestel Elektronik, Ziraat Katılım, Fibabanka, Vakıf Katılım, Albaraka Türk, Migros Ticaret, SASA Polyester, Rönesans Holding, Enerjisa Enerji, Kuveyt Türk, TAV Airports, Petkim, QNB Bank Türkiye, DenizBank, TSKB, WE Soda [UK/TR], Ford Otosan, Mersin Port, Ülker, Ziraat Bank, Anadolu Efes, Arçelik), UAE 45 (incl. Ajman Bank PJSC, Sweihan PV Power Company PJSC, Omniyat Holdings [OMNIYT], Fertiglobe plc [FERTIGLB], Galaxy Pipeline Assets BidCo, ADQ [Abu Dhabi Developmental Holding], National Bank of Fujairah [NBF], Emirates Islamic, Bank of Sharjah, ADNOC Drilling, Emaar Development, ADNOC Logistics & Services, Commercial Bank of Dubai [CBD], RAKBANK, Sharjah Islamic Bank [SIB], Tabreed, The Emirates Group, Borouge Group International, ADNOC Distribution, Masdar, Dubai Aerospace Enterprise [DAE], e&/Etisalat, ADNOC Gas, DEWA, ADIB, ADNOC Murban, AD Ports, Dubai Holding, Mashreqbank, Mubadala/MDGH), South Africa 29 (incl. Valterra Platinum [VAL], Mondi plc, Northam Platinum, Telkom SA, Vodacom Group, Investec Group, Shoprite Holdings, DBSA, Redefine Properties, The Bidvest Group, Harmony Gold, Growthpoint Properties, Prosus/Naspers, Impala Platinum, Sibanye-Stillwater, AngloGold Ashanti, Petra Diamonds, Absa, Nedbank, Sappi, Transnet), Saudi Arabia 25 (incl. EIG Pearl Holdings, GreenSaif Pipelines [Filings-Full], AviLease, Bank Albilad, ADES Holding, Bank AlJazira, The Arab Energy Fund [TAEF/APICORP], Almarai, The Saudi Investment Bank [SAIB], Cenomi Centers, Arab National Bank [ANB], Saudi Awwal Bank [SAB], Alinma Bank, Banque Saudi Fransi [BSF], Saudi Aramco, PIF, Ma'aden), Poland 20 (incl. KRUK S.A., Pepco Group [PCO], CANPACK Group, Globe Trade Centre [GTC], Alior Bank, BGK, Bank Millennium, Cyfrowy Polsat, PZU Group, Enea S.A., Santander Bank Polska, KGHM Polska Miedź, Energa, TAURON Polska Energia, mBank, InPost, Bank Pekao, PKO Bank Polski, ORLEN, PGE), Kazakhstan 15 (incl. Samruk-Kazyna, Kazakhstan Temir Zholy [KTZ], Bank CenterCredit, Kazakhtelecom, ForteBank, Kazatomprom, Air Astana, Samruk-Energy, KEGOC, Tengizchevroil, DBK, Kaspi.kz, KMG, Halyk, QazaqGaz [Filings-Full]), Israel 16 (incl. Ormat Technologies [ORA], Ratio Energies, Tamar Petroleum, NewMed Energy, Elbit Systems, Azrieli Group, First International Bank of Israel [FIBI], Israel Electric Corp [IEC], Energean Israel Finance, Leviathan Bond Ltd, ICL Group, Teva, Bank Leumi, Bank Hapoalim, Israel Discount Bank, Mizrahi Tefahot), Qatar 12 (incl. Qatar Insurance Company [QIC], Ahli Bank Qatar [ABQK], Dukhan Bank, Masraf Al Rayan, Doha Bank, Qatar International Islamic Bank [QIIB], Nakilat, Qatar Islamic Bank [QIB], Commercial Bank of Qatar, QatarEnergy, QNB, Ooredoo), Romania 12 (incl. Raiffeisen Bank Romania [RBRO], Electrica S.A., BRD - Groupe Société Générale, CEC Bank, Globalworth, Banca Comercială Română [BCR], NEPI Rockcastle, OMV Petrom, Digi Communications, Banca Transilvania, Romgaz, Hidroelectrica), Nigeria 11 (incl. Bank of Industry [BOI], GTCO, Fidelity Bank Nigeria, Access Holdings, First HoldCo, Seplat, UBA, Zenith), Oman 11 (incl. OQ Gas Networks [OQGN], Oman Arab Bank [OAB], Nama Electricity Distribution [NEDC / Mazoon], Bank Dhofar, Sohar International, National Bank of Oman [NBO], Oman Electricity Transmission [OETC], Energy Development Oman [EDO], Bank Muscat, Omantel, OQ), Czech Republic 10 (incl. CTP N.V., Czechoslovak Group [CSG], Energo-Pro, Allwyn International, Česká spořitelna, CPI Property Group, Komerční banka, e& PPF Telecom Group, EP Infrastructure [EPIF], ČEZ), Kuwait 11 (incl. Gulf Investment Corporation [GIC], Kuwait International Bank [KIB], Al Ahli Bank of Kuwait [ABK], Warba Bank, Gulf Bank, Boubyan Bank, NBK, Burgan Bank, KIPCO, Equate, MEGlobal/KIPC), Pan-Africa 8 (incl. Axian Telecom, Airtel Africa, BOAD [WAEMU], Trade & Development Bank [TDB], Africa Finance Corporation [AFC], Ecobank/ETI, Afreximbank, Helios Towers), Uzbekistan 9 (incl. JSCB Agrobank, JSC Asakabank, Kapitalbank, Ipoteka Bank, UzAuto Motors, Navoi Mining, NBU, SQB, Uzbekneftegaz), Ukraine 9 (incl. Ferrexpo plc [FXPO], Kernel Holding, Vodafone Ukraine, Naftogaz [Filings-Full], Ukrenergo, Metinvest, MHP, DTEK, Ukrainian Railways), Hungary 7 (incl. EXIM Hungary, MFB Hungarian Development Bank, Wizz Air, MBH Bank, MVM Group, MOL, OTP Bank), Bahrain 9 (incl. Al Salam Bank, GFH Financial Group [GFH Bank], Gulf International Bank [GIB], Bahrain Mumtalakat, National Bank of Bahrain [NBB], BBK, Bank ABC, Aluminium Bahrain [Alba], Bapco Energies), Georgia 6 (incl. Georgia Global Utilities [GGU], Silknet, Georgian Railway, Bank of Georgia / Lion Finance, Georgia Capital, TBC Bank), Lithuania 4 (Maxima Grupe, AB Artea Bankas, Akropolis Group, Ignitis grupė), Morocco 4 (incl. Bank of Africa [BMCE], Banque Centrale Populaire [BCP], Attijariwafa Bank, OCP), Egypt 4 (Telecom Egypt [ETEL], National Bank of Egypt [NBE], Banque Misr, CIB Egypt), Slovakia 4 (Slovenská sporiteľňa [SLSP], eustream, a.s., SPP – distribúcia, a.s., ZSE Slovakia), Latvia 4 (Eleving Group S.A., AS Citadele banka, Latvenergo, airBaltic), Estonia 3 (AS LHV Group, Eesti Energia, Luminor Bank), Kenya 3 (incl. KCB Group, I&M Group, Equity Group Holdings), Angola 3, Armenia 2 (Ardshinbank, Ameriabank), Azerbaijan 2 (SOCAR, International Bank of Azerbaijan / ABB), Ghana 2, Jordan 2 (Hikma Pharmaceuticals, Arab Bank), Iraq 3 (Genel Energy [GENL], DNO ASA [DNO], Pearl Petroleum), Cyprus 1 (Bank of Cyprus Holdings [BOCH]), Serbia 1 (Telekom Srbija), Zambia 1 (First Quantum Minerals), Mauritius 1 (MCB Group), Bulgaria 1 (Bulgarian Energy Holding [BEH]), Slovenia 2 (Petrol d.d., NLB Group), Croatia 1 (HEP Group [Hrvatska elektroprivreda]), Côte d'Ivoire 1 (Endeavour Mining), Netherlands/SEE 1 (United Group B.V.), and single names in Moldova, Brazil, Bermuda, Ireland. The full list with quotes is `themes/corporate-monitor.md`.

Index names with no record yet (build from filings with `/run credit <issuer>`, Cognitive Credit first where covered; priority order is by likely CEMBI weight):

- Armenia / Uzbekistan: JSC Asakabank, Ardshinbank, Ameriabank, Kapitalbank UZB, Ipoteka Bank, and UzAuto Motors are all covered; tertiary Uzbekistan: Saneg, Almalyk (AGMK, no FY24 EBITDA breakdown in public IPO disclosures).
- Kazakhstan / Georgia: Samruk-Kazyna, Bank CenterCredit, Kazakhtelecom, ForteBank, Kazatomprom, Air Astana, Silknet, Tengizchevroil, KMG, Halyk, QazaqGaz, Kaspi.kz, DBK, Samruk-Energy, and KEGOC are all covered.
- GCC & Levant: AviLease, Hikma Pharmaceuticals, Nama Electricity Distribution (NEDC / Mazoon), Emirates Islamic, Arab Bank, ADNOC Drilling, Emaar Development, Bank AlJazira, Warba Bank, GIB, TAEF/APICORP, Mumtalakat, Bank Dhofar, Sohar International, Dukhan Bank, NBB, Gulf Bank, Almarai, ADNOC L&S, NBO, SAIB, CBD, RAKBANK, Masraf Al Rayan, Cenomi Centers, Doha Bank, QIIB, SIB, ANB, BBK, Tabreed, OETC, SAB, Emirates Group, Bank ABC, Nakilat, Borouge, DIB, ADNOC Distribution, Masdar, DAE, EDO, Alba, QIB, Alinma, BSF, Saudi Aramco, PIF, ADNOC Murban, ADNOC Gas, AD Ports, e&, DEWA, ADIB, Dubai Holding, Mubadala/MDGH, QatarEnergy, QNB, CBQ, NBK, Boubyan, Burgan, KIPCO, MAF, Mashreqbank, Ma'aden, SEC, Ooredoo, Bank Muscat, Omantel, OQ all covered; tertiary GCC: GEMS Education (bonds redeemed Jul-24 post Brookfield buyout).
- Israel: NewMed Energy, Elbit Systems, Azrieli Group, FIBI, IEC, Teva, Leumi, Hapoalim, Discount, Mizrahi, Energean Israel, Leviathan Bond, ICL Group all covered.
- Africa: Telkom SA, MCB Group, Vodacom, Bank of Africa (BMCE), Investec, Shoprite, Axian Telecom, Airtel Africa, KCB Group, I&M Group, BCP Morocco, DBSA, Redefine, Bidvest, Equity Group, BOAD, Fidelity NG, TDB, Harmony Gold, Growthpoint, AFC, Endeavour Mining, Banque Misr, CIB Egypt, Attijariwafa, Ecobank/ETI, and all SA/NG banks & corps covered; tertiary: Standard Bank Namibia.
- Baltics & CEE / Turkey: Vestel Elektronik (Turkey), Maxima Grupe & AB Artea Bankas (Lithuania), Electrica S.A. (Romania), AS Citadele banka (Latvia), CTP N.V. (Czechia), Latvenergo & airBaltic (Latvia), Ignitis grupė (Lithuania), Eesti Energia & Luminor Bank (Estonia), Ziraat Katılım, CEC Bank, EXIM Hungary, Alior Bank, MFB Hungarian Development Bank, PZU Group, Enea S.A., Albaraka Türk, Migros Ticaret, Česká spořitelna, CPI Property Group, Santander Bank Polska, KGHM, Globalworth, Bulgarian Energy Holding, MBH Bank, BCR, NEPI Rockcastle, SASA Polyester, Rönesans Holding, Enerjisa Enerji, Kuveyt Türk, TAV Airports, Komerční banka, Energa, OMV Petrom, TAURON, mBank, InPost, e& PPF, Digi, Banca Transilvania, NLB, EPIF, CEZ, ORLEN, MOL, OTP, Pekao, PKO BP, MVM, Romgaz, Hidroelectrica all covered; tertiary sovereign/quasi: Türkiye Wealth Fund (TVF — summary FY24-25 FS archived in `inbox/filings/tvf/`, lacks consolidated D&A breakdown).
- 21-Dec-26 additions (`database/issuers`): Georgia Global Utilities (GGU, Georgia), eustream, a.s. (Slovakia), Mondi plc (South Africa/UK), AS LHV Group (Estonia), Bank of Cyprus Holdings (Cyprus), plus Sampa Otomotiv upgraded to `Filings-Full`.
- 26-Dec-26 additions (`database/issuers`): Ajman Bank PJSC [AJB] (UAE), Sweihan PV Power Company P.J.S.C. [SWEIHAN] (UAE), Eleving Group S.A. [ELEV] (Latvia), KRUK S.A. [KRU] (Poland), Genel Energy plc [GENL] (Iraq), and Ormat Technologies, Inc. [ORA] (Israel).
- 25-Dec-26 additions (`database/issuers`): Omniyat Holdings Ltd [OMNIYT] (UAE), Fertiglobe plc [FERTIGLB] (UAE), Valterra Platinum Ltd [VAL] (South Africa), OQ Gas Networks SAOG [OQGN] (Oman), DNO ASA [DNO] (Kurdistan Iraq/North Sea), and Ferrexpo plc [FXPO] (Ukraine).
- 24-Dec-26 additions (`database/issuers`): Pepco Group [PCO] (Poland/CEE), Oman Arab Bank [OAB] (Oman), Galaxy Pipeline Assets BidCo [GALAXY] (UAE), EIG Pearl Holdings [EIGPRL] (Saudi Arabia), and CANPACK Group [CANPCK] (Poland/US), plus GreenSaif Pipelines [GRNSAF] upgraded from Excluded to `Filings-Full`.
- 23-Dec-26 additions (`database/issuers`): Slovenská sporiteľňa [SLSP] (Slovakia), Raiffeisen Bank S.A. [RBRO] (Romania), HEP Group [Hrvatska elektroprivreda] (Croatia), Petrol d.d. (Slovenia), and Ratio Energies L.P. (Israel).
- 22-Dec-26 additions (`database/issuers`): SPP – distribúcia, a.s. (Slovakia), ZSE Slovakia (Slovakia), Türk Ekonomi Bankası [TEB] (Turkey), Gulf Investment Corporation [GIC] (Kuwait), and Tamar Petroleum Ltd. (Israel).

## GBI-EM Global Diversified, CEEMEA local markets

South Africa, Turkey, Poland, Hungary, Czech Republic, Romania (and Serbia since its 2024 inclusion; Egypt and Nigeria are not constituents because of convertibility) are the CEEMEA local-currency markets the desk trades against GBI-EM. Their official data (policy rate, CPI, REER z-score, reserves, BOP) sits on the sovereign dashboard and in `themes/macro-monitor.md`; the method is `frameworks/local-currency-rates-fx.md`; the desk page is `local_em.html`. Local yields and FX forwards are market data: `[BBG]` items for Reza.

## What a run should do with this page

- Record the EMBI GD and CEMBI BD weights and the index flags (IG/HY, diversified cap) on the sovereign or issuer page with the report date, from Reza's capture of the monthly index report.
- Treat month-end rebalances, new issues entering and exclusions as dated catalysts in `themes/calendar.md`.
- When a CEEMEA sovereign or corporate is not covered here, create its page (`pipeline/make_sovereign_pages.py` or `pipeline/make_issuer_pages.py`) before analysing it, so the facts have a home.

## Gaps (to fill with sourced facts, not from memory)

- Index weights by country and the top issuer weights: `[BBG: JPEIGLBL Index / JPM index report]`.
- Eurobond curves and spread levels for every sovereign: the dashboard's market columns are empty until Reza answers the `[BBG]` items.
- Emirate-level pages (Abu Dhabi, Dubai, Sharjah) and the GCC quasi-sovereign issuer pages.

## 27-Dec-26 Universe Expansion (+6 CEEMEA Issuers -> 374 Issuers Total)
- **Bulgaria**: Added Eastern European Electric Company B.V. (Electrohold, `eeec`, Utilities, EUR 500m 6.50% May-2030 Guaranteed Secured, Ba2/BB).
- **Hungary**: Added 4iG Plc (`4ig`, Telecom/Defence, HUF 370.75bn BGS 2031/II bullet, Moody's Ba3 / proposed Ba1 international bond).
- **Kenya**: Added Safaricom PLC (`safaricom`, Telecom/M-PESA, KES 20bn 10.40% Dec-2030 Green DMTN under KES 40bn programme, Vodacom 55% consolidated).
- **Morocco**: Added Tanger Med Port Authority (`tanger_med`, Infrastructure, BBB-/Baa3, MAD 4.61bn domestic bond stack).
- **Nigeria**: Added FCMB Group Plc (`fcmb`, Banks, NGN 950bn debt / 24.6% CAR post-CBN recapitalisation).
- **Israel**: Added ZIM Integrated Shipping Services Ltd. (`zim`, Industrials, $3.43bn cash/bonds vs $5.15bn charter leases + $82m loans, 14-Dec-26 revised Hapag-Lloyd GCA filing).

## 28-Dec-26 Universe Expansion (+6 CEEMEA Issuers -> 380 Issuers Total)
- **Israel**: Added Bazan Group (`bazan`, Energy, EY-reviewed 9M26 EBITDA $964m / Net Debt $690m / Series J–Q & USD bank stack) and Bezeq (`bezeq`, TMT, `ilAA / Aa2.il`, 9M26 EBITDA ILS 2,920m / Net Debt ILS 5,540m / Series 11–14).
- **Ukraine**: Added Interpipe Holdings PLC (`interpipe`, Metals & Mining, H125 EBITDA $160.9m / net cash $12.8m pre-May-26 full redemption of $300m 8.375% Eurobond) and JSC Ukreximbank (`ukreximbank`, Banks, FY25 net profit UAH 6.96bn / 1Q26 CAR 17.5% / Stage 3 NPL down to 23.6% / `XS2010039209` Nov-29 Sub LPN).
- **Kazakhstan**: Added Nostrum Oil & Gas PLC (`nostrum`, Energy, Distressed Wind-Down post Oct-26 Zhaikmunai sale & $240m SSN par payoff leaving ~$100m 1%/13% SUN stub `USN64884AE41`).
- **Saudi Arabia (Supranational)**: Added Islamic Development Bank (`isdb`, Banks/MDB, `Aaa/AAA/AAA`, FY25 assets $42.37bn / equity $18.07bn / S&P RAC 64.0% / 95.5% sovereign-guaranteed portfolio).

## 29-Dec-26 Universe Expansion (+5 CEEMEA Issuers -> 385 Issuers Total)
- **Czech Republic**: Added NET4GAS, s.r.o. (`net4gas`, Utilities, Fitch `BBB+` / Sr Unsecured `A-`, audited FY25 rev CZK 6,457m / FCF +CZK 3,421m / borrowings slashed ~30% to CZK 23.8bn ahead of RP6 single revenue cap).
- **Kazakhstan**: Added Freedom Holding Corp. (`freedom_holding`, Diversified Financials, SEC 10-K/10-Q H1 FY27 rev $1,642.6m / assets $16.61bn / equity $2.02bn / $1.40bn Freedom SPC bonds).
- **Bahrain**: Added Beyon B.S.C. (`beyon`, TMT, KPMG-audited FY25 & reviewed 9M26 rev BD 372.8m / EBITDA BD 139.3m / FCF +BD 49.8m / ex-lease net debt ~1.1x).
- **Qatar**: Added Barwa Real Estate Company Q.P.S.C. (`barwa`, Real Estate, EY-reviewed 9M26 rev QAR 1,567m / Cash EBITDA QAR 974m / FCF +QAR 772m / QAR 12.92bn Islamic debt vs QAR 32.0bn IP).
- **South Africa**: Added Airports Company South Africa SOC Ltd (`acsa`, Infrastructure, Moody's `Ba2 Positive`, AGSA FY25 & FY26 rev R8.81bn / EBITDA R2.84bn / R7.5bn debt vs R6.4bn cash = 0.4x net leverage).

## 30-Dec-26 Universe Expansion (+5 CEEMEA Issuers -> 390 Issuers Total)
- **Nigeria**: Added MTN Nigeria Communications Plc (`mtn_nigeria`, TMT, KPMG-audited FY24/25 & 9M26 rev N4,613.3bn / EBITDA N2,624.5bn [56.9%] / FCF +N1,203.6bn / N47.7bn ex-lease net cash & 100% NGN fixed borrowings) and Dangote Cement Plc (`dangote_cement`, Materials, KPMG-audited FY24/25 & reviewed 9M26 rev N3,774.2bn / EBITDA N1,766.3bn [46.8%] / FCF +N1,434.8bn / swung to N51.1bn ex-lease net cash).
- **UAE**: Added Emirates Development Bank P.J.S.C. (`edb_uae`, Banks/DFI, 100% UAE Federal Gov owned, Fitch `AA-` Stable Dec-26 / S&P `AA`, KPMG-audited FY24/25 & reviewed 9M26 loans AED 8.78bn [+40.1% YTD] / Stage 3 NPL 1.43% / Equity AED 7.02bn [41.1%] / $5.0bn upsized EMTN shelf).
- **South Africa**: Added Exxaro Resources Limited (`exxaro`, Materials, audited FY24/25 AFS & reviewed 1H26 rev R22,128m / EBITDA R5,583m / CFO R5,201m / FCF R2,811m / R6.4bn ex-energy net cash post-R10.3bn manganese acquisition + R5.5bn undrawn Nov-2030 corporate RCF).
- **Hungary**: Added Gedeon Richter Plc (`gedeon_richter`, Healthcare, FY24/25 & Q3/9M26 rev HUF 695.9bn [+11.7% CER] / Clean EBIT +25% CER / Calc EBITDA HUF 262.1bn / CFO HUF 230.5bn / record pre-M&A FCF HUF 223.4bn / HUF 296.2bn net cash).

## 31-Dec-26 Universe Expansion (+5 CEEMEA Issuers -> 395 Issuers Total)
- **UAE (DIFC) / Ukraine & Eurasia TMT**: Added VEON Ltd. (`veon`, Technology, `BB-/BB-` S&P/Fitch, SEC 20-F & 3Q26 6-K rev $3,779m / Calc EBITDA $1,642m / FCF +$561m / ex-lease net leverage 1.05x / $1.4bn 2031-2033 refinancing).
- **Ukraine**: Added Astarta Holding PLC (`astarta`, Consumer/Agri-Industrial, WSE-listed AR25 & 9M26 rev EUR 307.9m / EBITDA EUR 39.9m / strict FCF +EUR 3.4m vs FY25 -EUR 91.4m / Note 2b 31-Dec-26 bank covenant breach waiver watch).
- **Kuwait**: Added Commercial Bank of Kuwait K.P.S.C. (`cbk`, Banks, Fitch `A` Stable Dec-26 / Moody's `A2`, FY25 & 9M26 reviewed FS assets KD 5,285.5m / CAR 17.7% / LCR 178.7% / NSFR 105.4% / NPL 1.50%).
- **South Africa**: Added Sanlam Limited (`sanlam`, Financials/Insurance, Fitch `AA+(zaf)` / S&P `zaAA+` HoldCo & `AAA(zaf)/zaAAA` OpCos, FY24-25 PwC/KPMG IFRS 17 AFS rev R128.7bn / Net Operating Result R22.7bn / 1H26 Solvency 177% / Discretionary Capital R2.3bn).
- **Israel**: Added Enlight Renewable Energy Ltd. (`enlight`, Utilities, `A2.il / A.il`, SEC 20-F & 3Q26 6-K rev & tax benefits $640.7m / Adj EBITDA $468.0m / ~80% non-recourse project debt / $420m topco cash + $472m RCF).

## 01-Jan-27 Universe Expansion (+4 New CEEMEA Issuers & Al Rajhi Deepening -> 399 Issuers Total)
- **Saudi Arabia (Deepened Existing Dossier)**: Upgraded Al Rajhi Bank (`rajhi`, Banks, Moody's `Aa3` / S&P `A` / Fitch `A`) with full audited `2024A`–`2025A`–`9M26` primary FS series (9M26 assets SAR 1,075.6bn / net financing SAR 774.9bn / deposits SAR 700.3bn [61% CASA] / CAR 23.64% / CET1 16.8% / NPL 0.76% / LCR 165.8% / USD Senior, Social T2 & AT1 Sukuk stack).
- **Israel / UK North Sea**: Added Ithaca Energy plc (`ithaca_energy`, Energy, 52.4% Delek Group, `B1/BB-`, 9M26 rev $2,551.1m / Adj. EBITDAX $1,784.0m / strict FCF +$804.5m / Adj. Net Debt $988.5m [0.43x] / $1.90bn liquidity / $750m 8.125% 2029 & $686.3m 5.50% 2031 Senior Notes).
- **South Africa**: Added Pan African Resources plc (`pan_african`, Materials, LSE/JSE, FY26 audited rev $1,156.5m / Adj. EBITDA $609.4m / strict FCF +$399.4m / swung to $185.7m net cash [-0.30x] / $51.5m ZAR DMTN PARS02-03).
- **Namibia / Mali**: Added B2Gold Corp. (`b2gold`, Materials, SEC 40-F & 9M26 6-K, FY25 rev $3,061.2m / Calc EBITDA $1,823.1m / 9M26 rev $2,784.5m / strict FCF +$133.4m post-final prepaid gold delivery / $252.6m net debt [0.12x] / $460m 2.75% 2030 Convertibles & $800m RCF).
- **Côte d'Ivoire / Mali / Ethiopia**: Added Allied Gold Corporation (`allied_gold`, Materials, SEC 40-F & 9M26 6-K, FY25 Adj. EBITDA $523.8m / 9M26 rev $1,118.5m / Adj. EBITDA $479.9m / $379.1m cash vs $107.3m face 8.75% 2028 Convertibles / Kurmuk commissioned Q3-26).

## 02-Jan-27 Universe Expansion & Deepening (+5 New CEEMEA Issuers -> 404 Issuers Total, 400 Verified Models, 0 `thin_cv`)
- **Israel / US Power**: Added OPC Energy Ltd. (`opc_energy`, Utilities, `A1.il Positive`, KPMG 9M26 rev $1,271m / Prop. Adj. EBITDA $492m / unrestricted cash $1,418m vs $3,243m debt [74% non-recourse project finance] / 31-Dec-26 2.1 GW Project Shay $265m/yr IG hyperscaler capacity deal).
- **Israel / UK North Sea**: Added Delek Group Ltd. (`delek_group`, Oil & Gas, `A2.il / ilA- Stable`, Q3/9M26 TASE report consolidated rev ILS 6,345m / Calc EBITDA ILS 2,780m / FCF ILS 2,058m; HoldCo Series M/MA/MB ILS 4,747m par vs ILS 880m cash + ILS 500m RCF, 3.1x dividend interest cover, ~54% NewMed / 50.7% Ithaca / 40.4% Isracard).
- **Israel Semiconductors**: Added Tower Semiconductor Ltd. (`tower_semiconductor`, TMT / Semiconductors, `ilAA-`, 20-F & Q3/9M26 rev $1,399.9m [Q3 $526m, +33% YoY] / Q4 guided $600m on $1.1bn SiPho run-rate / $1,472.9m cash vs $153.7m debt = $1.32bn net cash) and Camtek Ltd. (`camtek`, TMT / Semiconductors, 20-F & 9M26 rev $416.2m [Q3 $161.3m, +28% YoY] / $877.1m cash+mkt sec vs $489.2m 0% Sep-2030 convertible notes = $387.9m net cash).
- **Israel SaaS**: Added Wix.com Ltd. (`wix_com`, TMT / Software, 20-F & 9M26 rev $1,674.4m / Base44 ~$250m ARR / FCF $202.1m / pivoted to $584.2m net debt post-$1.62bn tender via $1,045.5m cash+mkt sec vs $500.1m bank facility + $1,129.6m 0% Sep-2030 converts).
- **Universe Audit & News**: Closed all `9` `thin_cv` flags (`allied_gold`, `astarta`, `b2gold`, `cbk`, `enlight`, `ithaca_energy`, `pan_african`, `sanlam`, `veon`), deepened SEC/IR data (`elbit_systems` `2025A`/`Q326`, `teva`, `allied_gold`, `golar`), integrated 01–02 Jan 2027 news (`metinvest` `/run credit` + 31-Dec-26 UCC US Ch.11, `naftogaz` 506 attacks, `dtek` Jan-27 grid schedules, `ghana` 02-Jan-27 $590m maturity).
