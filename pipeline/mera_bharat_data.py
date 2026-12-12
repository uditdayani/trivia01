"""Hand-curated facts for the मेरा भारत (Mera Bharat) pack: Indian general knowledge.

Every list here is a closed, official set (states and UTs, the 8th Schedule,
UNESCO's list, Bharat Ratna recipients...), written out by hand because the
build machine can't reach Wikidata. Each list carries the date it is true to.
Review these before each reload; when a list changes (a new Bharat Ratna, a
new UNESCO site), add the name here and rerun build_mera_bharat.py.

Entities are grouped by kind. Each is (canonical name, [other accepted spellings]).
Entities that aren't a correct answer anywhere are kept on purpose, so a common
wrong guess ("Mahatma Gandhi" for Bharat Ratna) is recognised as a real person
who doesn't fit, rather than a misspelling.
"""

from __future__ import annotations

# ---------------------------------------------------------------- states and UTs
STATES: list[tuple[str, list[str]]] = [
    ("Andhra Pradesh", ["AP"]),
    ("Arunachal Pradesh", ["Arunachal"]),
    ("Assam", []),
    ("Bihar", []),
    ("Chhattisgarh", ["Chattisgarh", "Chhatisgarh"]),
    ("Goa", []),
    ("Gujarat", []),
    ("Haryana", []),
    ("Himachal Pradesh", ["Himachal", "HP"]),
    ("Jharkhand", []),
    ("Karnataka", []),
    ("Kerala", []),
    ("Madhya Pradesh", ["MP"]),
    ("Maharashtra", []),
    ("Manipur", []),
    ("Meghalaya", []),
    ("Mizoram", []),
    ("Nagaland", []),
    ("Odisha", ["Orissa"]),
    ("Punjab", []),
    ("Rajasthan", []),
    ("Sikkim", []),
    ("Tamil Nadu", ["TN", "Tamilnadu"]),
    ("Telangana", []),
    ("Tripura", []),
    ("Uttar Pradesh", ["UP"]),
    ("Uttarakhand", ["Uttaranchal"]),
    ("West Bengal", ["Bengal", "WB"]),
    # union territories
    ("Andaman and Nicobar Islands", ["Andaman and Nicobar", "Andaman", "Andamans", "Andaman & Nicobar"]),
    ("Chandigarh", []),
    ("Dadra and Nagar Haveli and Daman and Diu", ["Daman and Diu", "Dadra and Nagar Haveli", "Daman", "Diu", "DNHDD"]),
    ("Delhi", ["New Delhi", "NCT of Delhi", "National Capital Territory"]),
    ("Jammu and Kashmir", ["J&K", "Jammu & Kashmir", "Kashmir", "JK"]),
    ("Ladakh", []),
    ("Lakshadweep", []),
    ("Puducherry", ["Pondicherry", "Pondy"]),
]
UNION_TERRITORIES = {
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
}
# states and UTs on the sea (as of 2024)
COASTAL = {
    "Gujarat", "Maharashtra", "Goa", "Karnataka", "Kerala", "Tamil Nadu", "Andhra Pradesh",
    "Odisha", "West Bengal", "Puducherry", "Andaman and Nicobar Islands", "Lakshadweep",
    "Dadra and Nagar Haveli and Daman and Diu",
}

# ---------------------------------------------------------------- state capitals
# Each state's capital, plus the winter and summer capitals some states keep.
# Cities missing from GeoNames' 100,000+ list are added as EXTRA_PLACES below.
STATE_CAPITALS = {
    "Amaravati", "Itanagar", "Dispur", "Patna", "Raipur", "Panaji", "Gandhinagar", "Chandigarh",
    "Shimla", "Dharamshala", "Ranchi", "Bengaluru", "Thiruvananthapuram", "Bhopal", "Mumbai",
    "Nagpur", "Imphal", "Shillong", "Aizawl", "Kohima", "Bhubaneswar", "Jaipur", "Gangtok",
    "Chennai", "Hyderabad", "Agartala", "Lucknow", "Dehradun", "Gairsain", "Kolkata",
}
# small capitals and places GeoNames' 100,000+ list may lack: (name, aliases, population)
EXTRA_PLACES: list[tuple[str, list[str], int]] = [
    ("Amaravati", ["Amravati AP"], 100_000),
    ("Itanagar", [], 95_000),
    ("Dispur", [], 50_000),
    ("Panaji", ["Panjim", "Pangim"], 115_000),
    ("Gangtok", [], 100_000),
    ("Kohima", [], 100_000),
    ("Dharamshala", ["Dharamsala"], 60_000),
    ("Gairsain", [], 10_000),
    ("Shillong", [], 150_000),
    ("Aizawl", [], 300_000),
    ("Imphal", [], 270_000),
    ("Agartala", [], 400_000),
    ("Shimla", ["Simla"], 170_000),
    ("Kavaratti", [], 11_000),
    ("Port Blair", ["Sri Vijaya Puram"], 100_000),
    ("Leh", [], 30_000),
]

# ---------------------------------------------------------------- rivers
RIVERS: list[tuple[str, list[str]]] = [
    ("Ganga", ["Ganges", "Ganga river", "River Ganga"]),
    ("Yamuna", ["Jamuna"]),
    ("Brahmaputra", ["Brahmputra", "Bramhaputra"]),
    ("Godavari", []),
    ("Krishna", ["Krishna river"]),
    ("Kaveri", ["Cauvery", "Kaveri river"]),
    ("Narmada", ["Narmadha"]),
    ("Tapi", ["Tapti"]),
    ("Mahanadi", []),
    ("Sabarmati", []),
    ("Mahi", []),
    ("Luni", []),
    ("Chambal", []),
    ("Betwa", []),
    ("Son", ["Sone"]),
    ("Ghaghara", ["Ghaghra", "Karnali", "Sarayu", "Saryu"]),
    ("Gandak", ["Narayani"]),
    ("Kosi", ["Koshi"]),
    ("Gomti", ["Gomati"]),
    ("Ramganga", ["Ram Ganga"]),
    ("Mahananda", []),
    ("Punpun", []),
    ("Karmanasa", ["Karamnasa"]),
    ("Damodar", []),
    ("Hooghly", ["Hugli", "Bhagirathi-Hooghly"]),
    ("Bhagirathi", []),
    ("Alaknanda", []),
    ("Subarnarekha", ["Swarnarekha", "Suvarnarekha"]),
    ("Brahmani", []),
    ("Baitarani", ["Vaitarna"]),
    ("Vamsadhara", ["Vansadhara"]),
    ("Nagavali", ["Langulya"]),
    ("Pennar", ["Penna", "Penneru"]),
    ("Palar", []),
    ("Ponnaiyar", ["Thenpennai", "South Pennar"]),
    ("Rushikulya", []),
    ("Vaigai", []),
    ("Tamirabarani", ["Thamirabarani", "Tamraparni"]),
    ("Periyar", []),
    ("Bharathapuzha", ["Nila", "Ponnani river"]),
    ("Pamba", ["Pampa"]),
    ("Mandovi", ["Mahadayi", "Mhadei"]),
    ("Zuari", []),
    ("Sharavathi", []),
    ("Netravati", ["Netravathi"]),
    ("Kali", ["Kalinadi", "Kali river"]),
    ("Indus", ["Sindhu"]),
    ("Jhelum", []),
    ("Chenab", []),
    ("Ravi", []),
    ("Beas", []),
    ("Sutlej", ["Satluj"]),
    ("Tungabhadra", []),
    ("Bhima", []),
    ("Teesta", ["Tista"]),
    ("Barak", []),
    ("Ken", []),
    ("Tons", []),
]
# rivers that end in the Bay of Bengal (directly or through their own delta)
BAY_OF_BENGAL = {
    "Ganga", "Brahmaputra", "Mahanadi", "Godavari", "Krishna", "Kaveri", "Pennar", "Subarnarekha",
    "Brahmani", "Baitarani", "Vamsadhara", "Nagavali", "Palar", "Ponnaiyar", "Hooghly", "Rushikulya",
}
# rivers that end in the Arabian Sea (the Indus reaches it through Pakistan)
ARABIAN_SEA = {
    "Narmada", "Tapi", "Mahi", "Sabarmati", "Periyar", "Mandovi", "Zuari", "Sharavathi",
    "Netravati", "Bharathapuzha", "Kali", "Indus",
}
# rivers that join the Ganga itself, plus the two headstreams that meet to form it at Devprayag
GANGA_TRIBUTARIES = {
    "Yamuna", "Ghaghara", "Gandak", "Kosi", "Son", "Gomti", "Ramganga", "Mahananda", "Punpun",
    "Karmanasa", "Alaknanda", "Bhagirathi",
}

# ---------------------------------------------------------------- UNESCO World Heritage Sites
# All 44 sites in India, as of the 2025 session (Maratha Military Landscapes, 44th).
UNESCO_SITES: list[tuple[str, list[str]]] = [
    ("Taj Mahal", ["Taj"]),
    ("Agra Fort", ["Red Fort Agra"]),
    ("Ajanta Caves", ["Ajanta"]),
    ("Ellora Caves", ["Ellora", "Kailasa Temple"]),
    ("Group of Monuments at Mahabalipuram", ["Mahabalipuram", "Mamallapuram", "Shore Temple"]),
    ("Sun Temple, Konark", ["Konark", "Konark Sun Temple", "Konarak"]),
    ("Churches and Convents of Goa", ["Goa churches", "Basilica of Bom Jesus", "Bom Jesus", "Old Goa"]),
    ("Fatehpur Sikri", ["Fatehpur"]),
    ("Group of Monuments at Hampi", ["Hampi", "Vijayanagara"]),
    ("Khajuraho Group of Monuments", ["Khajuraho"]),
    ("Elephanta Caves", ["Elephanta"]),
    ("Great Living Chola Temples", ["Brihadeeswarar Temple", "Brihadisvara Temple", "Thanjavur temple", "Chola temples", "Big Temple"]),
    ("Group of Monuments at Pattadakal", ["Pattadakal"]),
    ("Humayun's Tomb", ["Humayun Tomb", "Humayuns Tomb"]),
    ("Qutb Minar", ["Qutub Minar", "Qutab Minar", "Qutb Minar and its Monuments"]),
    ("Buddhist Monuments at Sanchi", ["Sanchi", "Sanchi Stupa"]),
    ("Mountain Railways of India", ["Darjeeling Himalayan Railway", "Nilgiri Mountain Railway", "Kalka Shimla Railway", "Toy train", "Darjeeling toy train"]),
    ("Mahabodhi Temple", ["Mahabodhi", "Bodh Gaya", "Bodhgaya", "Mahabodhi Temple Complex"]),
    ("Rock Shelters of Bhimbetka", ["Bhimbetka"]),
    ("Champaner-Pavagadh", ["Champaner", "Pavagadh", "Champaner Pavagadh Archaeological Park"]),
    ("Chhatrapati Shivaji Terminus", ["CST", "CSMT", "Victoria Terminus", "VT", "Chhatrapati Shivaji Maharaj Terminus"]),
    ("Red Fort", ["Lal Qila", "Red Fort Complex", "Lal Quila"]),
    ("Jantar Mantar, Jaipur", ["Jantar Mantar"]),
    ("Hill Forts of Rajasthan", ["Chittorgarh", "Chittorgarh Fort", "Kumbhalgarh", "Amber Fort", "Amer Fort", "Jaisalmer Fort", "Ranthambore Fort", "Gagron Fort"]),
    ("Rani ki Vav", ["Rani ki Vav Patan", "Queen's Stepwell"]),
    ("Nalanda Mahavihara", ["Nalanda", "Nalanda University"]),
    ("Capitol Complex, Chandigarh", ["Capitol Complex", "Le Corbusier's Chandigarh"]),
    ("Historic City of Ahmadabad", ["Ahmedabad old city", "Ahmadabad", "Old Ahmedabad"]),
    ("Victorian Gothic and Art Deco Ensembles of Mumbai", ["Art Deco Mumbai", "Victorian Gothic Mumbai", "Oval Maidan"]),
    ("Jaipur City", ["Jaipur", "Pink City", "Walled City of Jaipur"]),
    ("Ramappa Temple", ["Kakatiya Rudreshwara Temple", "Rudreshwara Temple", "Ramappa"]),
    ("Dholavira", []),
    ("Santiniketan", ["Shantiniketan"]),
    ("Sacred Ensembles of the Hoysalas", ["Hoysala temples", "Belur", "Halebidu", "Somanathapura"]),
    ("Moidams", ["Charaideo Moidams", "Moidams of the Ahom Dynasty", "Ahom Moidams"]),
    ("Maratha Military Landscapes", ["Maratha forts", "Raigad", "Shivneri", "Pratapgad", "Sindhudurg", "Vijaydurg", "Lohagad", "Panhala", "Rajgad", "Salher", "Suvarnadurg", "Khanderi", "Gingee Fort", "Shivaji forts"]),
    ("Kaziranga National Park", ["Kaziranga"]),
    ("Keoladeo National Park", ["Keoladeo", "Bharatpur Bird Sanctuary", "Bharatpur"]),
    ("Manas Wildlife Sanctuary", ["Manas", "Manas National Park"]),
    ("Sundarbans National Park", ["Sundarbans", "Sunderbans", "Sundarban"]),
    ("Nanda Devi and Valley of Flowers", ["Valley of Flowers", "Nanda Devi", "Nanda Devi National Park"]),
    ("Western Ghats", ["Sahyadri", "Sahyadris"]),
    ("Great Himalayan National Park", ["GHNP"]),
    ("Khangchendzonga National Park", ["Kanchenjunga National Park", "Khangchendzonga", "Kanchenjunga"]),
]
# well-known places that are NOT on the list, so they read as real but wrong
NOT_UNESCO: list[tuple[str, list[str]]] = [
    ("Golden Temple", ["Harmandir Sahib"]),
    ("Gateway of India", []),
    ("India Gate", []),
    ("Hawa Mahal", []),
    ("Charminar", []),
    ("Mysore Palace", []),
    ("Lotus Temple", []),
    ("Meenakshi Temple", ["Meenakshi Amman Temple"]),
    ("Statue of Unity", []),
    ("Victoria Memorial", []),
]

# ---------------------------------------------------------------- languages
LANGUAGES: list[tuple[str, list[str]]] = [
    ("Assamese", ["Asamiya", "Axomiya"]),
    ("Bengali", ["Bangla"]),
    ("Bodo", []),
    ("Dogri", []),
    ("Gujarati", []),
    ("Hindi", []),
    ("Kannada", []),
    ("Kashmiri", ["Koshur"]),
    ("Konkani", []),
    ("Maithili", []),
    ("Malayalam", []),
    ("Manipuri", ["Meitei", "Meiteilon", "Meetei"]),
    ("Marathi", []),
    ("Nepali", ["Gorkhali"]),
    ("Odia", ["Oriya"]),
    ("Punjabi", ["Panjabi"]),
    ("Sanskrit", ["Samskrit", "Samskritam"]),
    ("Santali", ["Santhali"]),
    ("Sindhi", []),
    ("Tamil", []),
    ("Telugu", []),
    ("Urdu", []),
    # real languages that aren't in the 8th Schedule (or aren't classical)
    ("English", []),
    ("Bhojpuri", []),
    ("Rajasthani", []),
    ("Marwari", []),
    ("Tulu", []),
    ("Khasi", []),
    ("Mizo", []),
    ("Garo", []),
    ("Gondi", []),
    ("Haryanvi", []),
    ("Awadhi", []),
    ("Pali", []),
    ("Prakrit", []),
    ("Chhattisgarhi", []),
    ("Kodava", []),
    ("Garhwali", []),
    ("Kumaoni", []),
    ("Magahi", []),
]
# the 22 languages of the 8th Schedule of the Constitution
SCHEDULED_LANGUAGES = {
    "Assamese", "Bengali", "Bodo", "Dogri", "Gujarati", "Hindi", "Kannada", "Kashmiri", "Konkani",
    "Maithili", "Malayalam", "Manipuri", "Marathi", "Nepali", "Odia", "Punjabi", "Sanskrit",
    "Santali", "Sindhi", "Tamil", "Telugu", "Urdu",
}
# classical languages, as of the October 2024 additions
CLASSICAL_LANGUAGES = {
    "Tamil", "Sanskrit", "Telugu", "Kannada", "Malayalam", "Odia", "Marathi", "Pali", "Prakrit",
    "Assamese", "Bengali",
}

# ---------------------------------------------------------------- people
# (canonical name, [other spellings]). Surnames for "surname alone" matching are
# taken from the last word of the name unless given in SURNAME.
PEOPLE: list[tuple[str, list[str]]] = [
    # Bharat Ratna, 1954-2024 (53)
    ("C. Rajagopalachari", ["Rajaji", "Chakravarti Rajagopalachari"]),
    ("Sarvepalli Radhakrishnan", ["S Radhakrishnan", "Dr Radhakrishnan"]),
    ("C. V. Raman", ["CV Raman", "Chandrasekhara Venkata Raman"]),
    ("Bhagwan Das", []),
    ("M. Visvesvaraya", ["Visvesvaraya", "Mokshagundam Visvesvaraya", "Sir M Visvesvaraya", "Visvesvarayya"]),
    ("Jawaharlal Nehru", ["Pandit Nehru", "Nehru", "Chacha Nehru"]),
    ("Govind Ballabh Pant", ["G B Pant", "Gobind Ballabh Pant"]),
    ("Dhondo Keshav Karve", ["Maharshi Karve", "D K Karve"]),
    ("Bidhan Chandra Roy", ["B C Roy", "Dr B C Roy"]),
    ("Purushottam Das Tandon", ["P D Tandon"]),
    ("Rajendra Prasad", ["Dr Rajendra Prasad"]),
    ("Zakir Husain", ["Zakir Hussain", "Dr Zakir Husain"]),
    ("Pandurang Vaman Kane", ["P V Kane"]),
    ("Lal Bahadur Shastri", ["Shastri", "Shastriji"]),
    ("Indira Gandhi", []),
    ("V. V. Giri", ["VV Giri", "Varahagiri Venkata Giri"]),
    ("K. Kamaraj", ["Kamaraj", "Kamarajar"]),
    ("Mother Teresa", ["Teresa", "Saint Teresa"]),
    ("Vinoba Bhave", ["Acharya Vinoba Bhave"]),
    ("Khan Abdul Ghaffar Khan", ["Abdul Ghaffar Khan", "Frontier Gandhi", "Badshah Khan", "Bacha Khan"]),
    ("M. G. Ramachandran", ["MGR", "MG Ramachandran"]),
    ("B. R. Ambedkar", ["Ambedkar", "BR Ambedkar", "Babasaheb Ambedkar", "Bhimrao Ambedkar", "Dr Ambedkar"]),
    ("Nelson Mandela", ["Mandela"]),
    ("Rajiv Gandhi", []),
    ("Vallabhbhai Patel", ["Sardar Patel", "Sardar Vallabhbhai Patel"]),
    ("Morarji Desai", []),
    ("Abul Kalam Azad", ["Maulana Azad", "Maulana Abul Kalam Azad"]),
    ("J. R. D. Tata", ["JRD Tata", "Jehangir Ratanji Dadabhoy Tata"]),
    ("Satyajit Ray", []),
    ("Gulzarilal Nanda", ["G L Nanda"]),
    ("Aruna Asaf Ali", []),
    ("A. P. J. Abdul Kalam", ["APJ Abdul Kalam", "Abdul Kalam", "Dr Kalam", "APJ Kalam"]),
    ("M. S. Subbulakshmi", ["MS Subbulakshmi", "Subbulakshmi"]),
    ("Chidambaram Subramaniam", ["C Subramaniam"]),
    ("Jayaprakash Narayan", ["JP Narayan", "Jai Prakash Narayan", "Loknayak Jayaprakash Narayan", "JP"]),
    ("Amartya Sen", []),
    ("Gopinath Bordoloi", ["Lokapriya Gopinath Bordoloi"]),
    ("Ravi Shankar", ["Pandit Ravi Shankar"]),
    ("Lata Mangeshkar", ["Lata", "Lata ji"]),
    ("Bismillah Khan", ["Ustad Bismillah Khan"]),
    ("Bhimsen Joshi", ["Pandit Bhimsen Joshi"]),
    ("C. N. R. Rao", ["CNR Rao"]),
    ("Sachin Tendulkar", ["Sachin", "Tendulkar"]),
    ("Madan Mohan Malaviya", ["Malaviya", "Mahamana Malaviya"]),
    ("Atal Bihari Vajpayee", ["Vajpayee", "Atal ji", "Atal Vajpayee"]),
    ("Pranab Mukherjee", []),
    ("Bhupen Hazarika", []),
    ("Nanaji Deshmukh", []),
    ("Karpoori Thakur", []),
    ("L. K. Advani", ["LK Advani", "Lal Krishna Advani", "Advani"]),
    ("P. V. Narasimha Rao", ["PV Narasimha Rao", "Narasimha Rao", "PVNR"]),
    ("Charan Singh", ["Chaudhary Charan Singh", "Chaudhry Charan Singh"]),
    ("M. S. Swaminathan", ["MS Swaminathan", "Swaminathan"]),
    # Prime Ministers not already above
    ("Narendra Modi", ["Modi", "Narendra Damodardas Modi"]),
    ("Manmohan Singh", ["Dr Manmohan Singh"]),
    ("V. P. Singh", ["VP Singh", "Vishwanath Pratap Singh"]),
    ("Chandra Shekhar", ["Chandrashekhar"]),
    ("H. D. Deve Gowda", ["Deve Gowda", "HD Deve Gowda", "Devegowda"]),
    ("I. K. Gujral", ["IK Gujral", "Inder Kumar Gujral", "Gujral"]),
    # Olympic medallists in individual events, 1900-2024
    ("Norman Pritchard", ["Norman Gilbert Pritchard"]),
    ("K. D. Jadhav", ["KD Jadhav", "Khashaba Dadasaheb Jadhav", "Khashaba Jadhav"]),
    ("Leander Paes", ["Paes"]),
    ("Karnam Malleswari", ["Malleswari", "Karnam Malleshwari"]),
    ("Rajyavardhan Singh Rathore", ["Rajyavardhan Rathore", "Rathore", "RVS Rathore"]),
    ("Abhinav Bindra", ["Bindra"]),
    ("Vijender Singh", ["Vijender"]),
    ("Sushil Kumar", []),
    ("Saina Nehwal", ["Saina"]),
    ("Mary Kom", ["MC Mary Kom", "Mangte Chungneijang Mary Kom"]),
    ("Gagan Narang", ["Narang"]),
    ("Vijay Kumar", ["Vijay Kumar shooter"]),
    ("Yogeshwar Dutt", ["Yogeshwar"]),
    ("P. V. Sindhu", ["PV Sindhu", "Sindhu", "Pusarla Venkata Sindhu"]),
    ("Sakshi Malik", ["Sakshi"]),
    ("Neeraj Chopra", ["Neeraj"]),
    ("Mirabai Chanu", ["Saikhom Mirabai Chanu", "Mirabai", "Chanu"]),
    ("Lovlina Borgohain", ["Lovlina", "Borgohain"]),
    ("Ravi Kumar Dahiya", ["Ravi Dahiya", "Dahiya"]),
    ("Bajrang Punia", ["Bajrang", "Punia"]),
    ("Manu Bhaker", ["Manu", "Bhaker"]),
    ("Swapnil Kusale", ["Swapnil", "Kusale"]),
    ("Aman Sehrawat", ["Aman", "Sehrawat"]),
    # real people who are common wrong guesses
    ("Mahatma Gandhi", ["Gandhi ji", "Gandhiji", "Mohandas Karamchand Gandhi", "Bapu", "MK Gandhi"]),
    ("Subhas Chandra Bose", ["Netaji", "Subhash Chandra Bose", "Netaji Subhas Chandra Bose"]),
    ("Bhagat Singh", []),
    ("Milkha Singh", ["Flying Sikh"]),
    ("P. T. Usha", ["PT Usha", "Usha"]),
    ("Dhyan Chand", ["Major Dhyan Chand"]),
    ("Ratan Tata", []),
    ("Amitabh Bachchan", ["Big B", "Amitabh"]),
    ("Virat Kohli", ["Kohli"]),
    ("MS Dhoni", ["Dhoni", "Mahendra Singh Dhoni"]),
    ("Sarabjot Singh", ["Sarabjot"]),
    ("Lakshya Sen", []),
    ("Sarojini Naidu", []),
    ("Rabindranath Tagore", ["Tagore", "Gurudev Tagore"]),
]
# Initials and surname, for "first name + surname" and "surname alone" matching.
SURNAME = {
    "Mother Teresa": None, "Khan Abdul Ghaffar Khan": "khan", "Mary Kom": "kom",
    "Bhagwan Das": "das", "Lata Mangeshkar": "mangeshkar",
}

BHARAT_RATNA = {name for name, _ in PEOPLE[:53]}
PRIME_MINISTERS = {
    "Jawaharlal Nehru", "Gulzarilal Nanda", "Lal Bahadur Shastri", "Indira Gandhi", "Morarji Desai",
    "Charan Singh", "Rajiv Gandhi", "V. P. Singh", "Chandra Shekhar", "P. V. Narasimha Rao",
    "Atal Bihari Vajpayee", "H. D. Deve Gowda", "I. K. Gujral", "Manmohan Singh", "Narendra Modi",
}
OLYMPIC_INDIVIDUAL = {
    "Norman Pritchard", "K. D. Jadhav", "Leander Paes", "Karnam Malleswari", "Rajyavardhan Singh Rathore",
    "Abhinav Bindra", "Vijender Singh", "Sushil Kumar", "Saina Nehwal", "Mary Kom", "Gagan Narang",
    "Vijay Kumar", "Yogeshwar Dutt", "P. V. Sindhu", "Sakshi Malik", "Neeraj Chopra", "Mirabai Chanu",
    "Lovlina Borgohain", "Ravi Kumar Dahiya", "Bajrang Punia", "Manu Bhaker", "Swapnil Kusale",
    "Aman Sehrawat",
}

# ---------------------------------------------------------------- questions
# (slug, theme, kind, text, the set of correct canonical names, as-of note)
QUESTIONS: list[tuple[str, str, str, str, str]] = [
    ("mb-state-or-ut", "states", "state", "Name an Indian state or union territory", "states_all"),
    ("mb-coastal", "states", "state", "Name a state or union territory with a coastline", "coastal"),
    ("mb-state-capital", "cities", "city", "Name a state capital (winter and summer capitals count)", "capitals"),
    ("mb-city-1m", "cities", "city", "Name an Indian city with over 1 million people", "city_1m"),
    ("mb-bay-of-bengal", "rivers", "river", "Name a river that flows into the Bay of Bengal", "bay"),
    ("mb-arabian-sea", "rivers", "river", "Name a river that flows into the Arabian Sea", "arabian"),
    ("mb-ganga-tributary", "rivers", "river", "Name a river that joins the Ganga", "ganga"),
    ("mb-unesco", "heritage", "place", "Name a UNESCO World Heritage Site in India", "unesco"),
    ("mb-scheduled-language", "languages", "language", "Name one of the 22 languages in the 8th Schedule of the Constitution", "scheduled"),
    ("mb-classical-language", "languages", "language", "Name a language India recognises as classical", "classical"),
    ("mb-bharat-ratna", "people", "person", "Name a Bharat Ratna recipient", "bharat_ratna"),
    ("mb-prime-minister", "people", "person", "Name a Prime Minister of India (acting PMs count)", "pms"),
    ("mb-olympic-individual", "people", "person", "Name an Indian who won an Olympic medal in an individual event", "olympics"),
]

# ---------------------------------------------------------------- cities by state
# "Name a city in <state> with 100,000+ people", from GeoNames. GeoNames gives
# each city a numbered region; a well-known city in each state names that number.
STATE_ANCHORS = {
    "Mumbai": "Maharashtra", "Lucknow": "Uttar Pradesh", "Bhopal": "Madhya Pradesh",
    "Ahmedabad": "Gujarat", "Bengaluru": "Karnataka", "Chennai": "Tamil Nadu", "Jaipur": "Rajasthan",
    "Hyderabad": "Telangana", "Visakhapatnam": "Andhra Pradesh", "Kolkata": "West Bengal",
    "Patna": "Bihar", "Ludhiana": "Punjab", "Faridabad": "Haryana",
}
# states with enough 100,000+ cities for a question of their own
STATE_CITY_QUESTIONS = list(STATE_ANCHORS.values())
# neighbourhoods GeoNames lists as cities: real places, but not answers
SUBURBS = {
    "Borivli", "Airoli", "Kukatpalli", "Lal Bahadur Nagar", "Malkajgiri", "Quthbullapur",
    "Ambattur", "Alandur", "Pallavaram", "Karol Bagh", "Rohini", "Narela", "Nangloi Jat", "Deoli",
    "Gajuwaka", "Bhayandar", "Serilingampalle", "Rajendranagar", "Uppal Kalan", "Tiruvottiyur",
    "Madhavaram", "Avadi", "Kirari Suleman Nagar", "Sultan Pur Majra", "Bhalswa Jahangir Pur",
    "Dallo Pura", "Hastsal", "Karawal Nagar", "Burari", "Sultanpur Majra", "Vejalpur",
    # GeoNames gives these a whole block's population, not the town's
    "Gosaba", "Kultali", "Punasa",
}
# current official names for places GeoNames knows by an older form; the old
# form stays an accepted spelling
CITY_RENAMES = {
    "Chanda": "Chandrapur", "Dhulia": "Dhule", "Fyzabad": "Ayodhya", "Ellore": "Eluru",
    "Cuddapah": "Kadapa", "Monghyr": "Munger", "Belgaum": "Belagavi", "Gulbarga": "Kalaburagi",
    "Bijapur": "Vijayapura", "Bellary": "Ballari", "Palghat": "Palakkad", "Ferozepore": "Firozpur",
    "Barddhaman": "Bardhaman", "Ahmadnagar": "Ahilyanagar", "Hoshangabad": "Narmadapuram",
    "Amarnath": "Ambernath", "Dinapore": "Danapur", "Chapra": "Chhapra", "Shimoga": "Shivamogga",
    "Tumkur": "Tumakuru", "Hubli": "Hubballi", "Mangalore": "Mangaluru", "Tuticorin": "Thoothukudi",
    "Trichinopoly": "Tiruchirappalli", "Murwara": "Katni", "Chittaurgarh": "Chittorgarh",
    "Jhunjhunun": "Jhunjhunu", "Ganganagar": "Sri Ganganagar",
    "Dam Dam": "Dum Dum", "Darjiling": "Darjeeling", "Saugor": "Sagar", "Tanjore": "Thanjavur",
    "Gonda City": "Gonda", "Mothihari": "Motihari", "Ramgundam": "Ramagundam",
    "Mirialguda": "Miryalaguda", "Suriapet": "Suryapet", "Chanduasi": "Chandausi",
    "Bahraigh": "Bahraich", "Robertsonpet": "Kolar Gold Fields", "Rajapalaiyam": "Rajapalayam",
    "Ingraj Bazar": "English Bazar", "Puruliya": "Purulia",
}
CITY_EXTRA_ALIASES = {
    "Aurangabad": ["Chhatrapati Sambhajinagar", "Sambhajinagar"], "Bardhaman": ["Burdwan"],
    "Ayodhya": ["Faizabad"], "Bihar Sharif": ["Biharsharif"], "Kolar Gold Fields": ["KGF"],
    "Thanjavur": ["Tanjore"], "Darjeeling": ["Darjiling"], "English Bazar": ["Malda", "Ingraj Bazar"],
    "Hugli": ["Hooghly", "Chinsurah", "Hugli-Chinsurah"],
}

# ---------------------------------------------------------------- Wikidata lists
# (slug, theme, kind, text, file in data/wikidata, expected size range). A list
# outside its range is skipped with a warning: Wikidata may be incomplete.
WIKIDATA_QUESTIONS = [
    ("mb-filmfare-best-film", "films", "film", "Name a film that won the Filmfare Award for Best Film", "filmfare_best_film", (50, 85)),
    ("mb-national-award-film", "films", "film", "Name a film that won the National Film Award for Best Feature Film", "national_award_best_film", (50, 85)),
    ("mb-films-srk", "films", "film", "Name a film starring Shah Rukh Khan", "films_srk", (60, 140)),
    ("mb-films-aamir", "films", "film", "Name a film starring Aamir Khan", "films_aamir", (30, 90)),
    ("mb-films-amitabh", "films", "film", "Name a film starring Amitabh Bachchan", "films_amitabh", (120, 260)),
    ("mb-films-rajinikanth", "films", "film", "Name a film starring Rajinikanth", "films_rajinikanth", (100, 220)),
    ("mb-national-park", "nature", "place", "Name a national park in India", "national_parks", (80, 125)),
    ("mb-tiger-reserve", "nature", "place", "Name a tiger reserve in India", "tiger_reserves", (40, 70)),
    ("mb-param-vir-chakra", "awards", "person", "Name a Param Vir Chakra recipient", "param_vir_chakra", (21, 21)),
    ("mb-president", "people", "person", "Name a President of India", "presidents", (14, 16)),
    ("mb-phalke-award", "awards", "person", "Name a Dadasaheb Phalke Award winner", "phalke_award", (45, 60)),
    ("mb-jnanpith-award", "awards", "person", "Name a Jnanpith Award winner", "jnanpith_award", (50, 75)),
]

# Wikidata's English label is sometimes a translation; players use the title the
# film was released under. The Wikidata label stays an accepted spelling.
FILM_TITLES = {
    "Sometimes Happiness Sometimes Sadness...": "Kabhi Khushi Kabhie Gham",
    "Fear is necessary": "Darna Zaroori Hai",
    "The Stranger": "Agantuk",
}
# not feature films, or not released yet
FILM_EXCLUDE = {"Madness in the Desert", "King", "Jailer 3", "Khabardar", "Larger than life"}
FILM_LAST_YEAR = 2025
