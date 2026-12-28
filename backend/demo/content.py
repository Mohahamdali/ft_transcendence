"""What the demo community says and sells. Pictures are file names in demo/images, without .jpg."""

# username, first name, last name, city, birth date, bio, avatar, cover
PEOPLE = [
    ("yasmine_benali", "Yasmine", "Benali", "Rabat", "1997-04-12", "Architect. Early swims, long walks, strong coffee.", "avatar-yasmine", "beach"),
    ("karim_alaoui", "Karim", "Alaoui", "Casablanca", "1993-09-03", "I fix old motorcycles and sometimes they even start.", "avatar-karim", "motorcycle-dials"),
    ("ines_moreau", "Inès", "Moreau", "Lyon", "1999-01-27", "Baker in training. Ask me about sourdough.", "avatar-ines", "cooking"),
    ("leo_martin", "Léo", "Martin", "Annecy", "1995-06-18", "Mountains on weekends, code on weekdays.", "avatar-leo", "lake"),
    ("sofia_rossi", "Sofia", "Rossi", "Milan", "1996-11-05", "Film cameras and slow travel.", "avatar-sofia", "havana"),
    ("adam_idrissi", "Adam", "Idrissi", "Marrakech", "1998-02-20", "Guitar, football, repeat.", "avatar-adam", "guitar-close"),
    ("clara_dubois", "Clara", "Dubois", "Paris", "1994-08-09", "Moving flats again. Everything must go.", "avatar-clara", "city-lights"),
    ("youssef_tazi", "Youssef", "Tazi", "Tangier", "1992-12-14", "Climber, father of two, terrible singer.", "avatar-youssef", "climb-red"),
]

# Friends of Yasmine come first, so her account shows a full site.
FRIENDS = [(0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (0, 6), (1, 5), (1, 7), (2, 6), (3, 7), (3, 4), (4, 6), (5, 7), (2, 4)]
REQUESTS = [(7, 0)]

# name, privacy, cover, description, members (the first one owns the group)
GROUPS = [
    ("Weekend Hikers", "public", "lake-peaks", "Easy and hard trails, shared cars, and someone always brings cake.", [3, 0, 7, 4, 6]),
    ("Home Cooks", "public", "cooking", "Recipes that work, photos of the ones that did not.", [2, 0, 6, 5]),
    ("Old Bikes, Old Cars", "public", "car-headlight", "Restoring, riding and complaining about spare parts.", [1, 5, 7]),
    ("Film Photography", "public", "camera-parts", "Share a roll, ask about light, swap lenses.", [4, 0, 3]),
    ("Climbing Crew", "private", "climb-rock", "Our weekly sessions. Ask to join if you climb with us.", [7, 3, 0]),
]

# author, hours ago, text, pictures, group name or None, reactions {person: kind}, comments [(person, text, [(person, reply)])]
POSTS = [
    (3, 2, "Woke up at five for this. No filter, no regrets, no feeling in my fingers.", ["lake", "lake-peaks"], None,
     {0: "liked", 1: "liked", 4: "liked", 6: "liked", 7: "liked"},
     [(0, "Unreal. Where is this?", [(3, "Two hours from Annecy, then a short climb. I will send you the route.")]), (7, "You said you were sleeping in!", [])]),
    (2, 5, "First ramen from scratch. The broth took eleven hours and disappeared in nine minutes.", ["ramen"], None,
     {0: "liked", 6: "liked", 4: "liked", 5: "haha"},
     [(6, "Next time you call me at hour ten.", [(2, "Deal. Bring bowls.")]), (5, "Eleven hours! I give up after eleven minutes.", [])]),
    (1, 8, "She is finally on the road again. Three months, two wrong carburettors, one very patient neighbour.", ["motorcycle-night", "motorcycle-dials"], None,
     {5: "liked", 7: "liked", 0: "liked"}, [(5, "Beautiful work. When do we ride?", [(1, "Sunday morning if it stays dry.")])]),
    (0, 11, "The sea was empty this evening. Best meeting of the day.", ["beach"], None,
     {3: "liked", 4: "liked", 6: "liked", 1: "liked"}, [(4, "That light! Please tell me you had a real camera with you.", [(0, "Only my phone, sorry.")])]),
    (4, 15, "Found this one parked in the sun as if it was waiting for the photo.", ["car-yellow"], None,
     {1: "liked", 0: "liked", 6: "liked"}, [(1, "If the owner sells it, call me first.", [])]),
    (5, 20, "Rehearsal tonight. The neighbours have been warned.", ["guitar-play"], None,
     {0: "liked", 7: "haha", 1: "liked"}, [(7, "Is it too late to move?", [(5, "You live in another city!")])]),
    (6, 26, "Last coffee on this balcony before the move. I will miss the noise.", ["coffee-terrace"], None,
     {0: "sad", 2: "sad", 4: "liked"}, [(2, "New place, new balcony. I am bringing bread.", [])]),
    (7, 31, "My daughter asked why I climb. I said for the view. She said the lift exists.", ["climb-red"], None,
     {3: "haha", 0: "haha", 5: "haha", 1: "haha"}, [(3, "She is not wrong.", [])]),
    (0, 38, "What is everyone reading this month? I need something for a long train ride.", [], None,
     {4: "liked"}, [(4, "Anything by Natalia Ginzburg.", []), (3, "The map of the line. You will be the expert of the carriage.", [])]),
    (2, 44, "Market day. I came for onions and left with everything else.", ["spices", "vegetables"], None,
     {0: "liked", 6: "liked"}, []),
    (4, 52, "One evening, one roll of film, one very long exposure.", ["city-road", "city-lights"], None,
     {3: "liked", 0: "liked", 6: "liked", 5: "liked"}, [(0, "The second one belongs on a wall.", [])]),
    (3, 6, "Saturday: meet at the north car park at seven. Medium trail, about four hours, bring water and a warm layer.", ["trail"], "Weekend Hikers",
     {0: "liked", 7: "liked", 6: "liked"}, [(0, "I have two free seats from the station.", [(6, "One for me please!")]), (7, "I will bring the cake.", [])]),
    (4, 30, "From last week. The clouds opened for exactly one minute.", ["clouds"], "Weekend Hikers", {3: "liked", 0: "liked"}, []),
    (2, 12, "Simple dinner: roasted carrots, eggs, chickpeas and whatever herbs are left. Twenty minutes.", ["salad"], "Home Cooks",
     {0: "liked", 6: "liked", 5: "liked"}, [(6, "Made it tonight. Even the children ate it.", [])]),
    (1, 24, "Does anyone know a good shop for chrome parts? This headlight deserves better.", ["car-headlight"], "Old Bikes, Old Cars",
     {5: "liked"}, [(7, "Try the workshop behind the old port. Ask for Hassan.", [(1, "Going tomorrow, thank you.")])]),
    (4, 36, "Everything inside a camera, laid out on a table. I was nervous the whole time.", ["camera-parts"], "Film Photography",
     {0: "liked", 3: "liked"}, [(0, "And it works again?", [(4, "It does. I am as surprised as you.")])]),
    (7, 18, "New route opened today. Bring chalk and courage on Thursday.", ["climb-rock"], "Climbing Crew", {3: "liked", 0: "liked"}, []),
]

# seller, title, price, currency, category, condition, city, hours ago, sold, pictures, description
LISTINGS = [
    (6, "Yellow mid-century armchair", 145, "EUR", "home", "good", "Paris 11e", 3, False, ["armchair-orange"], "Very comfortable and solid. The fabric was cleaned last month. Selling because it does not fit in the new flat. Pick-up only, second floor with a lift."),
    (0, "City bike with basket", 1300, "MAD", "sports", "good", "Rabat", 5, False, ["bike-basket"], "Blue city bike, new tyres and brakes. The basket holds a full market bag. You can try it near Hassan Tower."),
    (1, "Yamaha XSR700, 2019", 5400, "EUR", "vehicles", "good", "Casablanca", 7, False, ["motorcycle-parked", "motorcycle-desert"], "21,000 km, full service history, always kept in a garage. Two keys. Small scratch on the left mirror, visible when you visit."),
    (4, "Rollei twin-lens film camera", 220, "EUR", "electronics", "used", "Milan", 9, False, ["camera-twin"], "Shutter speeds checked in March. The leather shows its age, the lens is clear. Comes with a test roll."),
    (5, "Acoustic guitar", 900, "MAD", "other", "good", "Marrakech", 12, False, ["guitar-garden", "guitar-close"], "Warm sound, new strings. Ideal for a first serious guitar. Soft case included."),
    (6, "White sofa, three seats", 380, "EUR", "home", "good", "Paris 11e", 14, False, ["sofa-white"], "Removable covers, no pets, no smokers. 210 cm wide. The table is for sale too, ask me."),
    (3, "Two-person camping tent", 85, "EUR", "sports", "used", "Annecy", 17, False, ["tent"], "Used for two summers and still waterproof. Weighs 2.6 kg. All pegs included."),
    (0, "Laptop 13 inch, 16 GB memory", 520, "EUR", "electronics", "good", "Rabat", 21, False, ["laptop"], "Battery at 88 percent. Fresh system, charger included. No dents, light wear on the keyboard."),
    (4, "Leather armchair and floor lamp", 160, "EUR", "home", "used", "Milan", 25, False, ["armchair-lamp"], "From my grandmother's reading room. Sold together."),
    (7, "Red canvas backpack", 250, "MAD", "clothing", "good", "Tangier", 28, False, ["backpack-red"], "20 litres, leather straps. Carried books, never rocks."),
    (2, "Moka coffee maker", 15, "EUR", "home", "used", "Lyon", 33, False, ["moka"], "Makes three cups. New seal. I now own four of these and must be stopped."),
    (5, "Running shoes, size 43", 45, "EUR", "clothing", "good", "Marrakech", 37, False, ["sneakers-grey"], "Worn five times. Too small for me, unfortunately."),
    (1, "Fiat 500, light blue", 7900, "EUR", "vehicles", "good", "Casablanca", 41, False, ["car-blue"], "Restored in 2023. Starts at the first turn, even in winter. Serious visits only."),
    (3, "Road bike, 54 cm", 480, "EUR", "sports", "good", "Annecy", 46, False, ["bike-handlebar"], "Aluminium frame, new red bar tape, serviced in autumn. More photos on request."),
    (3, "Field watch, leather strap", 110, "EUR", "other", "good", "Annecy", 48, False, ["watch"], "New battery, keeps perfect time. The strap has a nice patina."),
    (7, "Canvas satchel", 320, "MAD", "clothing", "good", "Tangier", 49, False, ["satchel"], "Fits a 15 inch laptop. Brass buckles, one small stain inside."),
    (4, "Over-ear headphones", 70, "EUR", "electronics", "good", "Milan", 50, False, ["headphones"], "Foldable, wired, great for long flights. New cushions."),
    (6, "Desk lamp", 18, "EUR", "home", "good", "Paris 11e", 55, False, ["desk-lamp"], "Metal, adjustable. Bulb included."),
    (7, "Potted plants, free to a good home", 0, "EUR", "home", "good", "Tangier", 60, False, ["plant"], "We are travelling for three months. They need water twice a month and a bit of sun."),
    (0, "Smartphone with charger", 1500, "MAD", "electronics", "used", "Rabat", 66, False, ["phone"], "Works perfectly, screen without cracks. Unlocked for all networks."),
    (2, "Bread workshop, 3 hours", 35, "EUR", "services", "new", "Lyon", 72, False, ["cooking"], "Learn one good loaf you can repeat at home. Groups of four, flour included."),
    (1, "Vintage bicycle", 95, "EUR", "sports", "used", "Casablanca", 90, True, ["bike-wall"], "Single speed, original paint."),
    (5, "Skateboard", 25, "EUR", "sports", "used", "Marrakech", 100, True, ["skateboard"], "New wheels last spring."),
]

# people, [(speaker, minutes ago, text)]
CHATS = [
    ([0, 3], [(3, 190, "Are you coming on Saturday?"), (0, 184, "Yes! I have two free seats if someone needs a lift."), (3, 180, "Perfect. Bring a warm jacket, it was 4 degrees up there."), (0, 176, "Noted. And coffee?"), (3, 171, "Always coffee."), (3, 12, "I put the route in the group.")]),
    ([0, 6], [(6, 300, "The movers come on Tuesday, wish me luck"), (0, 295, "Good luck! Do you still have the white sofa?"), (6, 290, "Still here. For you I throw in the table."), (0, 288, "Let me measure my living room tonight."), (6, 25, "So? Does it fit?")]),
    ([0, 1], [(0, 1500, "Is the motorcycle still for sale? My cousin is interested."), (1, 1490, "It is. He can come by any evening after six."), (0, 1488, "Great, I will tell him.")]),
    ([0, 4], [(4, 2900, "Your beach photo is lovely. Come shoot a roll with me when you are in Milan."), (0, 2880, "Only if you teach me how to load it."), (4, 2875, "Five minutes. Promise.")]),
]
GROUP_CHAT = ("Dinner on Friday", [2, 0, 6, 4], [
    (2, 420, "I cook, you bring dessert. Eight o'clock?"), (6, 410, "Yes! My plates are in boxes, so your place is perfect."),
    (0, 400, "I bring something with oranges."), (4, 390, "And I bring the camera."), (2, 40, "Any allergies I forgot?")])
