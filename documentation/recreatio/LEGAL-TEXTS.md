# Texts for the people and for Google

2026-12-30. This file replaces point 14 of AGES-AND-PROTECTION.md. The owner has asked for finished texts and does not want to review drafts. It gives no permission to push, deploy or publish.

## A. What to do with them

1. **Three static pages**, built like `frontend/public/usun-konto/` (no script, readable for everybody without signing in, not a PDF): `/prywatnosc/` (the old address comes back), `/regulamin/`, `/ochrona-dzieci/`. Polish first, English below. Put the day of going online in place of `{DATA}` / `{DATE}`.
2. **Check every sentence against the code before it goes online.** The texts were written from the state of 2026-12-29 on GitHub. What was built on 2026-12-30 is not in them yet, for example the bin of 30 days for pages, the nightly check of the signed record with its second place, and taking learning progress into Orbis. Add it where people should know it. Where the app does something else, correct the text and tell the owner. Nothing may stand there that is not true on that day. Look especially at section B.
3. **Link them** in the app: at sign-in and sign-up, in the account, in the footer of public pages, beside "Zgłoś". Google asks for the privacy policy in the store listing and inside the app.
4. **Agreeing before writing.** Whoever writes, uploads or publishes something for the first time agrees to the terms once (text in section F). Keep which version was agreed to and when. This also holds for people with a personal link and, once, for people who are already there. Installed older apps keep working. If this needs a migration, only add, and put it together with the others.
5. **The words change with the app.** Section G holds the passages that replace others when point 12 (no new conversation) and point 13 (ages and insight) are live. Not before.
6. Update `frontend/android/play/PLAY_CONSOLE.md`: address of the privacy policy, address of the standards for child safety, contact person, the answers about reporting and blocking, and a short list in German of what the owner enters in the console, in the right order.

## B. Facts to check first

| Statement in the texts | Where it comes from |
| --- | --- |
| **Who is responsible.** Decided by the owner on 2026-12-30: it is decentralised, every organisation answers for its own data, and no single parish can be named for all. What is left is the technical minimum (account name, sign-in, server, reports). There stands the operator who is named beside every clause already | `app/operator.ts`, DATA-CONTROLLER.md |
| A key computed from the password passes through the service for a moment, depending on the kind of account | `Identity/Auth.cs`, switch `SignIn:OwnKeys`; if all accounts have own keys, the sentence can go |
| Names of people with a personal link and in bookings are sealed, also the old rows | `Sql/0097_sealed_names.sql` |
| Session 14 days, last activity 180 days, reports 183 days, map measurements 60 days | `Auth.cs`, `ChatDelivery.cs`, `Reports.cs`, `MapTelemetry.cs` |
| How long the logs of the service and of the host are kept | `Program.cs` (default 7 days if switched on); host not known |
| Who can read files on pages with limited access that are not sealed (changed on 2026-12-30: only whoever may open the page gets them, but the service itself can read them) | OWNER-ANSWERS.md, point 3 |
| Outside addresses the browser or the app calls: only Firebase and OpenStreetMap. The service asks book catalogues by ISBN, without personal data. The models of Cantorium come from our own address | `Push.cs`, `OsmMap.tsx`, `GeoMap.tsx`, `scripts/cantorium-models.mjs` |
| Permissions of the edition for Google Play | `frontend/android/app/src/main/AndroidManifest.xml` |

---

## C. Privacy policy

### C.1 Polski

# Polityka prywatności

*Dotyczy strony recreatio.pl, usługi api.recreatio.pl i aplikacji REcreatio na Androida (pl.recreatio.app). Obowiązuje od {DATA}.*

REcreatio to platforma dla parafii, wspólnot i klas: grupy, kalendarze, zgłoszenia, rozmowy i nauka. Większość tego, co tu zapisujesz, szyfruje Twoje urządzenie, zanim cokolwiek wyśle. Poniżej piszemy, co widzimy, czego nie widzimy i po co.

## 1. Kto odpowiada za Twoje dane

REcreatio działa w sposób rozproszony. Żadna pojedyncza organizacja nie zbiera danych wszystkich.

- **Grupy, klasy, formularze i rezerwacje:** administratorem danych jest organizacja, która je prowadzi, na przykład parafia albo szkoła. Jej nazwę i kontakt znajdziesz przy formularzu, na stronie grupy albo na dole strony. Operator tylko przechowuje te dane w jej imieniu.
- **Prywatne rozmowy i notatki:** decydują o nich osoby, które je prowadzą. Operator przechowuje je w postaci zaszyfrowanej.
- **To, bez czego usługa nie działa:** nazwa konta, logowanie, serwer i zgłoszenia. Tu administratorem jest operator REcreatio, Michael Mleczek, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

Nie wiesz, do kogo napisać? Napisz do operatora, wskaże właściwą osobę.

## 2. Co jest zaszyfrowane

Te dane przechowujemy tylko w postaci zaszyfrowanej. Otworzyć je mogą osoby, które mają do nich klucz:

- imiona, nazwiska i inne dane osób,
- treść wiadomości, zdjęcia, pliki i nagrania,
- tytuły, miejsca i notatki prywatnych terminów, treść zadań,
- odpowiedzi w formularzach,
- odpowiedzi i postępy w nauce.

Hasło nie opuszcza Twojego urządzenia. Zależnie od rodzaju konta przy zakładaniu konta i logowaniu przez usługę przechodzi na chwilę klucz wyliczony z hasła. Służy do sprawdzenia, że to Ty. Nie zapisujemy go.

Treści publiczne nie są zaszyfrowane, na przykład strony dostępne dla wszystkich. Usługa może też odczytać strony i pliki z ograniczonym dostępem, jeśli autor ich nie zaszyfrował.

## 3. Co widzimy i po co

| Dane | Po co | Podstawa (RODO) |
| --- | --- | --- |
| Nazwa konta, dane do sprawdzenia hasła (nie samo hasło), daty założenia i logowań | prowadzenie konta | art. 6 ust. 1 lit. b |
| Sesje i nazwy Twoich urządzeń | utrzymanie zalogowania | art. 6 ust. 1 lit. b |
| Nazwy grup, przynależność i uprawnienia (jako identyfikatory), podpisana historia zmian ról i stron | udostępnianie treści właściwym osobom, bezpieczeństwo | art. 6 ust. 1 lit. b i f |
| Czas i rodzaj terminów, tytuły publiczne, czas i stan rezerwacji, treści publiczne | kalendarze, rezerwacje, strony | art. 6 ust. 1 lit. b i f |
| Kto i kiedy napisał wiadomość, jej rozmiar, potwierdzenia odczytania, czas ostatniej aktywności | działanie rozmów | art. 6 ust. 1 lit. b |
| Identyfikator telefonu do powiadomień, tylko gdy je włączysz | powiadomienia | art. 6 ust. 1 lit. a |
| Zgłoszenia: czego dotyczą i z jakiego powodu. Opis jest zaszyfrowany dla operatora | reagowanie na niedozwolone treści | art. 6 ust. 1 lit. c i f |
| Adres IP i dane techniczne w dziennikach serwera | bezpieczeństwo | art. 6 ust. 1 lit. f |
| Pomiary techniczne mapy (rodzaj urządzenia, czas wczytania), bez konta i bez adresu IP | naprawianie błędów | art. 6 ust. 1 lit. f |

W danych, za które odpowiada parafia, szkoła lub inna organizacja, podstawę podaje ona sama. Przynależność do grupy parafialnej może wskazywać na wyznanie, dlatego członków grupy widzą tylko osoby, które mają do tego prawo.

Nie ma u nas reklam, śledzenia, profilowania ani automatycznych decyzji. Nie sprzedajemy danych.

## 4. Dzieci i młodzież

Konto może samodzielnie założyć osoba, która ukończyła 16 lat. Młodsi korzystają z REcreatio za zgodą rodzica lub opiekuna, na przykład przez osobisty link do grupy lub klasy. O tę zgodę dba osoba, która prowadzi grupę. Rodzic może w każdej chwili zapytać o dane dziecka, poprawić je albo poprosić o ich usunięcie.

Zobacz też: [Ochrona dzieci](/ochrona-dzieci/).

## 5. Aplikacja na Androida

- Pyta o zgodę na powiadomienia, mikrofon i aparat dopiero wtedy, gdy ich potrzebuje. Wydanie z Google Play nie korzysta z lokalizacji, kontaktów, SMS-ów ani identyfikatora reklamowego.
- Powiadomienia budzi usługa Google (Firebase Cloud Messaging). Google widzi tylko urządzenie, czas i pusty sygnał, bez treści i nazwisk.
- Klucz urządzenia chroni magazyn kluczy Androida. Aplikacja nie tworzy kopii w chmurze.
- Poza Google Play istnieje osobne wydanie, które może być aplikacją do SMS-ów. Czyta SMS-y i kontakty tylko wtedy, gdy na to pozwolisz. Archiwum SMS-ów jest dobrowolne, a wiadomości są szyfrowane w telefonie przed wysłaniem.

## 6. Komu przekazujemy dane

- **Webio** (Hosting Webio, ul. Gwiaździsta 8/52, 66-400 Gorzów Wielkopolski): serwer i baza danych.
- **GitHub:** pliki strony recreatio.pl i pliki aplikacji poza Google Play. Przy wczytaniu widzi Twój adres IP, ale nie dane konta.
- **Google:** sygnał powiadomień, jeśli je włączysz, i sklep Google Play według własnych zasad.
- **OpenStreetMap:** obrazy mapy, gdy otworzysz stronę z mapą. Widzi Twój adres IP.
- **Asystent AI, którego sam podłączysz:** czyta tylko to, na co pozwolisz. Zgodę możesz cofnąć w każdej chwili.

GitHub i Google mogą przetwarzać dane poza Europejskim Obszarem Gospodarczym, na podstawie zabezpieczeń przewidzianych w RODO. Dane możemy też przekazać policji, prokuraturze lub sądowi, gdy wymaga tego prawo.

## 7. Jak długo

- Konto i Twoje dane: do usunięcia konta.
- Sesja: 14 dni. Czas ostatniej aktywności: 180 dni.
- Treść zgłoszenia: 183 dni po ostatecznej decyzji. Sama decyzja zostaje.
- Pomiary techniczne mapy: 60 dni.
- Dzienniki serwera: tak długo, jak wymaga tego bezpieczeństwo.
- Dane grup, klas i formularzy: tak długo, jak ustali organizacja, która za nie odpowiada.

## 8. Usunięcie konta

Konto usuniesz sam: **Konto → Usunięcie konta**. Co znika, a co zostaje, opisuje strona [Usunięcie konta](/usun-konto/).

## 9. Twoje prawa

Możesz zażądać dostępu do danych, ich poprawienia, usunięcia, ograniczenia przetwarzania i przeniesienia. Możesz się sprzeciwić przetwarzaniu i w każdej chwili cofnąć zgodę. Napisz na [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl) albo do organizacji, która prowadzi Twoją grupę. Odpowiemy najpóźniej w ciągu miesiąca.

Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych, ul. Stanisława Moniuszki 1A, 00-014 Warszawa. Jeśli za dane odpowiada parafia lub inna instytucja Kościoła katolickiego, właściwy jest Kościelny Inspektor Ochrony Danych.

## 10. Granice, o których warto wiedzieć

- Hasła nie da się odzyskać. Kto je zapomni i nie ma zachowanego klucza na żadnym urządzeniu, traci dostęp do zaszyfrowanych danych. Nikt ich wtedy nie otworzy, my też nie.
- Osobisty link działa jak klucz. Kto go ma, widzi to, co Ty. Nie przekazuj go dalej.
- Kto prowadzi grupę, może mieć dostęp do danych jej uczestników, także do ich miejsc z osobistym linkiem.
- Kto dostał od Ciebie wiadomość lub plik, zachowuje swoją kopię.

## 11. Zmiany

O ważnych zmianach powiemy w aplikacji i na tej stronie, zanim zaczną obowiązywać.

### C.2 English

# Privacy policy

*For the website recreatio.pl, the service api.recreatio.pl and the REcreatio app for Android (pl.recreatio.app). In force from {DATE}.*

REcreatio is a platform for parishes, communities and classes: groups, calendars, sign-ups, conversations and learning. Your device encrypts most of what you save here before it sends anything. Below we say what we see, what we do not see, and why.

## 1. Who is responsible for your data

REcreatio is decentralised. No single organisation collects everybody's data.

- **Groups, classes, forms and bookings:** the controller is the organisation that runs them, for example a parish or a school. You find its name and contact beside the form, on the page of the group or at the foot of the page. The operator only stores this data on its behalf.
- **Private conversations and notes:** the people who hold them decide about them. The operator stores them in encrypted form.
- **What the service cannot work without:** account name, sign-in, server and reports. Here the controller is the operator of REcreatio, Michael Mleczek, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

Not sure whom to ask? Write to the operator, who will point you to the right person.

## 2. What is encrypted

We keep the following only in encrypted form. It can be opened by the people who have the key to it:

- names and other personal details,
- the content of messages, photos, files and recordings,
- titles, places and notes of private events, and the content of tasks,
- answers in forms,
- answers and progress in learning.

Your password does not leave your device. Depending on the kind of account, a key computed from the password passes through the service for a moment when you sign up or sign in. It is used to check that it is you. We do not store it.

Public content is not encrypted, for example pages open to everybody. The service can also read pages and files with limited access if their author has not encrypted them.

## 3. What we see, and why

| Data | Why | Legal basis (GDPR) |
| --- | --- | --- |
| Account name, data for checking the password (not the password itself), dates of sign-up and sign-ins | running the account | Art. 6(1)(b) |
| Sessions and names of your devices | keeping you signed in | Art. 6(1)(b) |
| Names of groups, membership and permissions (as identifiers), signed history of changes to roles and pages | giving content to the right people, security | Art. 6(1)(b) and (f) |
| Time and kind of events, public titles, time and state of bookings, public content | calendars, bookings, pages | Art. 6(1)(b) and (f) |
| Who wrote a message and when, its size, read receipts, time of last activity | conversations | Art. 6(1)(b) |
| Identifier of the phone for notifications, only if you switch them on | notifications | Art. 6(1)(a) |
| Reports: what they concern and the kind of reason. The description is encrypted for the operator | acting on content that is not allowed | Art. 6(1)(c) and (f) |
| IP address and technical data in server logs | security | Art. 6(1)(f) |
| Technical measurements of the map (kind of device, loading time), without account or IP address | repairing faults | Art. 6(1)(f) |

For data that a parish, school or other organisation is responsible for, that organisation states the legal basis. Belonging to a parish group can point to a religion, so only people with the right to do so can see the members of a group.

There are no ads, no tracking, no profiling and no automated decisions. We do not sell data.

## 4. Children and young people

A person who has turned 16 can create an account alone. Younger people use REcreatio with the permission of a parent or guardian, for example through a personal link to a group or class. The person who leads the group makes sure this permission is there. A parent can ask about the child's data at any time, have it corrected or ask for it to be deleted.

See also: [Protection of children](/ochrona-dzieci/).

## 5. The Android app

- It asks for notifications, the microphone and the camera only when it needs them. The edition on Google Play does not use location, contacts, text messages or the advertising ID.
- Notifications are woken by a Google service (Firebase Cloud Messaging). Google sees only the device, the time and an empty signal, without content or names.
- The key of the device is protected by the Android Keystore. The app makes no copies in the cloud.
- Outside Google Play there is a separate edition that can be the app for text messages. It reads text messages and contacts only if you allow it. The archive of text messages is voluntary, and the messages are encrypted on the phone before they are sent.

## 6. Who receives data

- **Webio** (Hosting Webio, ul. Gwiaździsta 8/52, 66-400 Gorzów Wielkopolski, Poland): server and database.
- **GitHub:** the files of recreatio.pl and of the app outside Google Play. When they load, it sees your IP address, but no account data.
- **Google:** the signal for notifications if you switch them on, and the Google Play store under its own rules.
- **OpenStreetMap:** map images when you open a page with a map. It sees your IP address.
- **An AI assistant that you connect yourself:** it reads only what you allow. You can withdraw this at any time.

GitHub and Google may process data outside the European Economic Area, under the safeguards the GDPR provides for. We may also pass data to the police, a prosecutor or a court where the law requires it.

## 7. How long

- Account and your data: until the account is deleted.
- Session: 14 days. Time of last activity: 180 days.
- Text of a report: 183 days after the final decision. The decision itself stays.
- Technical measurements of the map: 60 days.
- Server logs: as long as security requires.
- Data of groups, classes and forms: as long as the responsible organisation decides.

## 8. Deleting your account

You delete it yourself: **Konto → Usunięcie konta** (Account → Account deletion). The page [Account deletion](/usun-konto/) says what goes and what stays.

## 9. Your rights

You can ask for access to your data, for correction, deletion, restriction and transfer. You can object to processing and withdraw consent at any time. Write to [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl) or to the organisation that runs your group. We answer within one month at the latest.

You can also complain to the President of the Personal Data Protection Office in Poland (Prezes Urzędu Ochrony Danych Osobowych), ul. Stanisława Moniuszki 1A, 00-014 Warszawa. If a parish or another institution of the Catholic Church is responsible for the data, the Church Data Protection Inspector (Kościelny Inspektor Ochrony Danych) is competent.

## 10. Limits worth knowing

- A password cannot be recovered. Whoever forgets it and has no key kept on any device loses access to the encrypted data. Nobody can open it then, and neither can we.
- A personal link works like a key. Whoever has it sees what you see. Do not pass it on.
- Whoever runs a group may have access to the data of its members, including their places with a personal link.
- Whoever received a message or file from you keeps their copy.

## 11. Changes

We announce important changes in the app and on this page before they take effect.

---

## D. Terms of use

### D.1 Polski

# Regulamin

*Obowiązuje od {DATA}.*

## 1. Czym jest REcreatio

REcreatio prowadzi operator, Michael Mleczek, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl). Przez stronę recreatio.pl i aplikację na Androida możesz korzystać z grup, kalendarzy, formularzy, rezerwacji, rozmów, zadań, stron i nauki. W aplikacji nie ma zakupów ani reklam.

Potrzebujesz aktualnej przeglądarki albo telefonu z Androidem i dostępu do internetu. Część funkcji działa też bez połączenia.

## 2. Konto i osobisty link

- Umowa o korzystanie zaczyna się, gdy zakładasz konto albo wchodzisz przez osobisty link i akceptujesz regulamin.
- Konto może samodzielnie założyć osoba, która ukończyła 16 lat. Młodsi korzystają za zgodą rodzica lub opiekuna.
- Podawaj prawdziwe dane, gdy prosi o nie grupa. Nie podszywaj się pod inną osobę.
- Hasło i osobisty link są tylko dla Ciebie. Hasła nie da się odzyskać.

## 3. Czego nie wolno

Nie wolno pisać, przesyłać ani publikować treści, które łamią prawo albo krzywdzą innych. W szczególności zabronione są:

- wszystko, co seksualizuje dzieci albo służy ich wykorzystaniu, także nawiązywanie z nimi kontaktu w takim celu,
- pornografia i inne treści seksualne, także intymne zdjęcia innych osób,
- groźby, przemoc, nawoływanie do niej i treści terrorystyczne,
- nękanie, poniżanie, zastraszanie i szantaż,
- nienawiść wobec ludzi z powodu pochodzenia, religii, płci, orientacji, niepełnosprawności lub choroby,
- zachęcanie do samobójstwa, samookaleczenia lub zaburzeń odżywiania,
- handel narkotykami, bronią i innymi nielegalnymi rzeczami,
- oszustwa, spam i złośliwe oprogramowanie,
- cudze dane, zdjęcia lub utwory, jeśli nie masz do nich prawa.

Nie wolno też omijać zabezpieczeń ani próbować wejść do cudzych danych.

## 4. Twoje treści

To, co tworzysz, należy do Ciebie. Pozwalasz nam tylko to przechowywać i pokazywać osobom, dla których to przeznaczysz. Odpowiadasz za to, co piszesz i publikujesz.

## 5. Kto prowadzi grupę

Kto prowadzi grupę, klasę lub formularz, dba o to, by:

- było jasne, kto odpowiada za dane i po co są zbierane,
- prosić tylko o dane, które są naprawdę potrzebne,
- mieć zgodę rodzica lub opiekuna, gdy uczestnik nie ma 16 lat,
- dawać dostęp tylko tym, którzy go potrzebują, i reagować na zgłoszenia.

## 6. Zgłaszanie i co robimy

Każdą niedozwoloną treść możesz zgłosić przyciskiem **Zgłoś** albo na stronie [recreatio.pl/#/zglos](https://recreatio.pl/#/zglos), także bez konta. Możesz też napisać na [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

- Zgłoszenie czyta i rozstrzyga człowiek, operator. Najpilniejsze są sprawy, w których komuś grozi krzywda.
- Prywatne treści są zaszyfrowane. Operator widzi z nich tylko to, co prześle zgłaszający, i nie przegląda rozmów sam z siebie.
- Operator może treść zablokować, usunąć albo odrzucić zgłoszenie. Autor dowiaduje się, co zablokowano i dlaczego, i ma co najmniej 14 dni na sprzeciw.
- Przy ciężkim lub powtarzającym się łamaniu regulaminu operator może zakończyć dostęp do REcreatio.
- Gdy chodzi o przestępstwo, zwłaszcza wobec dziecka, zawiadamiamy policję lub prokuraturę.

## 7. Reklamacje

Coś nie działa albo nie zgadzasz się z decyzją? Napisz na [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl) po polsku, niemiecku lub angielsku. Odpowiemy w ciągu 14 dni.

## 8. Zakończenie

Możesz przestać korzystać w każdej chwili i sam usunąć konto: **Konto → Usunięcie konta**. Co zostaje, opisuje strona [Usunięcie konta](/usun-konto/).

## 9. Odpowiedzialność

Staramy się, żeby REcreatio działało stale i bezpiecznie, ale przerwy i błędy mogą się zdarzyć. Nie używaj go do wzywania pomocy. W nagłym niebezpieczeństwie zadzwoń pod **112**. Regulamin nie ogranicza praw, które daje Ci prawo, w tym praw konsumenta.

## 10. Zmiany i prawo

O zmianach regulaminu powiemy w aplikacji co najmniej 14 dni wcześniej, chyba że prawo lub bezpieczeństwo wymaga szybszej zmiany. Jeśli się z nimi nie zgadzasz, możesz usunąć konto. Obowiązuje prawo polskie. Jeśli jako konsument mieszkasz w innym kraju, zachowujesz ochronę, którą daje Ci jego prawo.

O danych osobowych mówi [Polityka prywatności](/prywatnosc/), o bezpieczeństwie dzieci strona [Ochrona dzieci](/ochrona-dzieci/).

### D.2 English

# Terms of use

*In force from {DATE}.*

## 1. What REcreatio is

REcreatio is run by its operator, Michael Mleczek, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl). Through the website recreatio.pl and the Android app you can use groups, calendars, forms, bookings, conversations, tasks, pages and learning. The app has no purchases and no ads.

You need a current browser or an Android phone, and access to the internet. Some functions also work offline.

## 2. Account and personal link

- The agreement begins when you create an account, or enter through a personal link, and accept these terms.
- A person who has turned 16 can create an account alone. Younger people use REcreatio with the permission of a parent or guardian.
- Give true details when a group asks for them. Do not pretend to be somebody else.
- Your password and your personal link are for you alone. A password cannot be recovered.

## 3. What is not allowed

You may not write, send or publish anything that breaks the law or harms others. In particular the following are forbidden:

- anything that sexualises children or serves their exploitation, including making contact with them for this purpose,
- pornography and other sexual content, including intimate pictures of other people,
- threats, violence, calls for violence, and terrorist content,
- harassment, humiliation, bullying and blackmail,
- hatred against people because of origin, religion, sex, orientation, disability or illness,
- encouraging suicide, self-harm or eating disorders,
- trade in drugs, weapons and other illegal things,
- fraud, spam and malware,
- other people's data, pictures or works if you have no right to them.

You may not get around protections or try to enter other people's data.

## 4. Your content

What you create belongs to you. You only allow us to store it and to show it to the people you choose. You are responsible for what you write and publish.

## 5. Whoever runs a group

Whoever runs a group, class or form makes sure that:

- it is clear who is responsible for the data and why it is collected,
- only data that is really needed is asked for,
- the permission of a parent or guardian is there if a participant is under 16,
- access is given only to those who need it, and reports are acted on.

## 6. Reporting, and what we do

You can report any content that is not allowed with the button **Zgłoś** (Report) or at [recreatio.pl/#/zglos](https://recreatio.pl/#/zglos), also without an account. You can also write to [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

- A person, the operator, reads and decides every report. Cases where somebody may come to harm are the most urgent.
- Private content is encrypted. The operator sees only what the reporter sends, and does not look through conversations on his own.
- The operator can block or delete content or reject the report. The author learns what was blocked and why, and has at least 14 days to object.
- For serious or repeated breaches of these terms the operator can end access to REcreatio.
- If a crime is involved, above all against a child, we inform the police or a prosecutor.

## 7. Complaints

Something does not work, or you disagree with a decision? Write to [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl) in Polish, German or English. We answer within 14 days.

## 8. Ending

You can stop at any time and delete your account yourself: **Konto → Usunięcie konta** (Account → Account deletion). The page [Account deletion](/usun-konto/) says what stays.

## 9. Liability

We do our best to keep REcreatio running safely, but interruptions and faults can happen. Do not use it to call for help. In immediate danger call **112**. These terms do not limit rights the law gives you, including the rights of consumers.

## 10. Changes and law

We announce changes to these terms in the app at least 14 days before, unless the law or security requires a faster change. If you disagree, you can delete your account. Polish law applies. If you are a consumer living in another country, you keep the protection its law gives you.

For personal data see the [Privacy policy](/prywatnosc/), for the safety of children see [Protection of children](/ochrona-dzieci/).

---

## E. Protection of children

### E.1 Polski

# Ochrona dzieci w REcreatio

*Standardy przeciwdziałania wykorzystywaniu seksualnemu dzieci (CSAE). Dotyczą strony recreatio.pl i aplikacji REcreatio. Obowiązują od {DATA}.*

## Nasza zasada

W REcreatio nie ma miejsca na wykorzystywanie dzieci. Bezwzględnie zakazujemy:

- treści przedstawiających seksualne wykorzystywanie dziecka, także rysowanych i wytworzonych komputerowo,
- seksualizowania dzieci w słowach, obrazach i nagraniach,
- uwodzenia dziecka, namawiania go do spotkania, zdjęć lub rozmów w celu seksualnym,
- szantażowania dziecka i handlu dziećmi,
- zachęcania do takich czynów albo ich pochwalania.

## Jak zgłosić

1. W aplikacji: przycisk **Zgłoś** przy treści albo strona [recreatio.pl/#/zglos](https://recreatio.pl/#/zglos). Konto nie jest potrzebne.
2. E-mail: [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl), temat „Ochrona dzieci”.

Nie kopiuj i nie przesyłaj dalej zdjęć ani nagrań, na których krzywdzone jest dziecko. Wystarczy, że napiszesz, gdzie są.

**Dziecku grozi niebezpieczeństwo? Zadzwoń od razu pod 112.** Nie czekaj na naszą odpowiedź.

## Co robimy

- Takie zgłoszenia rozpatrujemy przed wszystkimi innymi.
- Treść blokujemy, gdy tylko wiemy, że łamie te zasady, a sprawcy możemy odebrać dostęp.
- Zawiadamiamy policję lub prokuraturę. Nielegalne treści w sieci zgłaszamy też do [Dyżurnet.pl](https://dyzurnet.pl).
- Prywatne rozmowy są zaszyfrowane i nie przeglądamy ich sami. Dlatego tak ważne jest każde zgłoszenie.

## Dorośli, którzy prowadzą grupy

Kto w REcreatio prowadzi grupę z dziećmi lub młodzieżą, przestrzega standardów ochrony małoletnich swojej parafii, szkoły lub organizacji. Pisze do dzieci tylko w sprawach grupy i reaguje na każdy sygnał krzywdy.

## Potrzebujesz rozmowy?

- **116 111:** telefon zaufania dla dzieci i młodzieży, bezpłatny, anonimowy, całodobowy.
- **800 12 12 12:** Dziecięcy Telefon Zaufania Rzecznika Praw Dziecka, bezpłatny, anonimowy, całodobowy.

## Osoba kontaktowa

Michael Mleczek, operator REcreatio, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

### E.2 English

# Protection of children in REcreatio

*Standards against child sexual abuse and exploitation (CSAE). They apply to the website recreatio.pl and the REcreatio app. In force from {DATE}.*

## Our rule

There is no place in REcreatio for the exploitation of children. We strictly forbid:

- material showing the sexual abuse of a child (CSAM), including drawn and computer-generated material,
- sexualising children in words, pictures or recordings,
- grooming a child, or talking a child into meetings, pictures or conversations for a sexual purpose,
- blackmailing a child, and trafficking in children,
- encouraging or approving of such acts.

## How to report

1. In the app: the button **Zgłoś** (Report) beside the content, or the page [recreatio.pl/#/zglos](https://recreatio.pl/#/zglos). You do not need an account.
2. By e-mail: [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl), subject "Child safety".

Do not copy or pass on pictures or recordings in which a child is being harmed. It is enough to write where they are.

**Is a child in danger? Call 112 at once.** Do not wait for our answer.

## What we do

- We deal with such reports before all others.
- We block content as soon as we know that it breaks these rules, and we can take away the offender's access.
- We inform the police or a prosecutor. We also report illegal content on the internet to [Dyżurnet.pl](https://dyzurnet.pl), the Polish hotline.
- Private conversations are encrypted, and we do not look through them on our own. That is why every report matters.

## Adults who run groups

Whoever runs a group with children or young people in REcreatio follows the child protection standards of their parish, school or organisation. They write to children only about matters of the group and act on every sign of harm.

## Do you need to talk?

In Poland:

- **116 111:** helpline for children and young people, free, anonymous, day and night.
- **800 12 12 12:** children's helpline of the Ombudsman for Children, free, anonymous, day and night.

## Contact person

Michael Mleczek, operator of REcreatio, [kontakt@recreatio.pl](mailto:kontakt@recreatio.pl).

---

## F. The step before writing for the first time

| | Text | Button |
| --- | --- | --- |
| Polski | **Zanim napiszesz.** Bądź dla innych dobry. Nie wolno krzywdzić, obrażać ani wysyłać treści seksualnych. Gdy coś Cię niepokoi, naciśnij „Zgłoś”. Akceptuję [Regulamin](/regulamin/) i znam [Politykę prywatności](/prywatnosc/). | Akceptuję |
| Deutsch | **Bevor du schreibst.** Sei gut zu den anderen. Verletzen, beleidigen und sexuelle Inhalte sind nicht erlaubt. Wenn dich etwas beunruhigt, tippe auf „Melden“. Ich nehme die [Nutzungsregeln](/regulamin/) an und kenne die [Datenschutzerklärung](/prywatnosc/). | Annehmen |
| English | **Before you write.** Be kind to others. Hurting, insulting and sexual content are not allowed. If something worries you, press "Report". I accept the [Terms of use](/regulamin/) and know the [Privacy policy](/prywatnosc/). | Accept |

For somebody under 16 a parent has to agree as well. Until point 13 is built, the person who leads the group makes sure of this on paper.

---

## G. Passages for later

### G.1 When point 12 (no new conversation with a person) is live

Add to section 6 of the terms and to "Jak zgłosić" / "How to report":

- **PL:** Możesz też zablokować osobę. Wtedy nie napisze do Ciebie i nie zaprosi Cię do nowej rozmowy, dopóki tego nie cofniesz.
- **EN:** You can also block a person. They can then not write to you or bring you into a new conversation until you lift it.

### G.2 When point 13 (ages and insight) is live

This replaces section 4 of the privacy policy. Section 2 of the terms gets the same three levels in short.

**PL**

Na początku pytamy o wiek.

- **Poniżej 13 lat:** konto zakłada i prowadzi rodzic lub opiekun. Dziecko widzi tylko to, co rodzic mu udostępni.
- **Od 13 lat do 16. urodzin:** konto powstaje tylko razem z kontem rodzica. Prowadzi je dziecko, a rodzic może wszystko przeczytać, ale nie pisze w jego imieniu.
- **Od 16. urodzin:** konto zakłada się samemu, a wgląd rodziców się kończy.

W klasie uczeń może przez kod QR dostać miejsce tylko do nauki, bez rozmów.

Kto z racji opieki lub nadzoru może czytać cudze treści, robi to świadomie, osobnym krokiem. Wszyscy, których to dotyczy, widzą wcześniej, kto ma takie prawo, a potem, kto i kiedy z niego skorzystał. Tego zapisu nikt nie może wyłączyć. Zapisujemy w nim kto, kiedy i do czego zajrzał, ale nie treść.

**EN**

We ask for the age at the beginning.

- **Under 13:** a parent or guardian creates and runs the account. The child sees only what the parent gives.
- **From 13 until the 16th birthday:** the account is created only together with a parent's account. The child runs it. The parent can read everything but does not write in the child's name.
- **From the 16th birthday:** a person creates the account alone, and the parents' insight ends.

In a class a pupil can get a place through the QR code that is only for learning, without conversations.

Whoever may read other people's content because of care or supervision does so on purpose, in a separate step. Everybody concerned sees beforehand who has this right, and afterwards who used it and when. Nobody can switch this record off. It keeps who looked, when and into what, but not the content.

Then also take out the sentence in section 10 of the privacy policy about whoever runs a group having access to places with a personal link, if that way is closed.
