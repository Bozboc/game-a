"""More mall shop types, merged into the generated data by gen_data.py.

Chosen from what shopping-centre tenant-mix guides list as the usual categories: fashion and accessories
(footwear, jewellery, sportswear), food and beverage (ice cream, bakery), health and beauty (pharmacy, optician,
cosmetics, salon), electronics and lifestyle (mobile accessories, books, home décor) and entertainment (arcade).
Same tuple formats as the specs in gen_data.py.
"""

# id, name, minSize, model, avgTicket, conversion, cogs, visitSeconds, color, buildCost
CATEGORIES = [
    ("icecream", "Ice Cream", "S", "retail", 7, 0.65, 0.28, 2, "#F78FB3", 18000),
    ("bakery", "Bakery", "S", "retail", 9, 0.55, 0.30, 3, "#D9A05B", 20000),
    ("shoes", "Footwear", "S", "retail", 70, 0.25, 0.50, 6, "#8E6BBF", 24000),
    ("jewelry", "Jewellery", "S", "retail", 260, 0.08, 0.55, 7, "#E0B100", 40000),
    ("cosmetics", "Cosmetics", "S", "retail", 38, 0.40, 0.40, 5, "#E94F9B", 26000),
    ("books", "Books", "S", "retail", 20, 0.45, 0.55, 6, "#4C8BF5", 18000),
    ("pharmacy", "Pharmacy", "S", "retail", 32, 0.55, 0.62, 4, "#1FA67A", 30000),
    ("optical", "Optician", "S", "retail", 190, 0.10, 0.35, 9, "#3FA7C9", 32000),
    ("mobile", "Mobile Shop", "S", "retail", 60, 0.22, 0.60, 5, "#5B6CFF", 28000),
    ("sports", "Sportswear", "M", "retail", 95, 0.28, 0.52, 6, "#F2542D", 45000),
    ("salon", "Salon & Spa", "M", "retail", 45, 0.35, 0.20, 8, "#B565D9", 50000),
    ("homedecor", "Home & Décor", "M", "retail", 70, 0.20, 0.50, 7, "#5FAE6B", 55000),
    ("arcade", "Game Arcade", "L", "retail", 28, 0.50, 0.15, 6, "#7C4DFF", 120000),
]

ELASTICITY = {"icecream": 1.4, "bakery": 1.2, "shoes": 1.5, "jewelry": 1.9, "cosmetics": 1.4, "books": 1.4,
              "pharmacy": 0.7, "optical": 1.0, "mobile": 1.6, "sports": 1.5, "salon": 1.2, "homedecor": 1.5, "arcade": 1.3}

CAPACITY = {"icecream": "tables", "bakery": "tables", "shoes": "racks", "jewelry": "cases", "cosmetics": "shelves",
            "books": "shelves", "pharmacy": "shelves", "optical": "displays", "mobile": "walls", "sports": "racks",
            "salon": "chairs", "homedecor": "shelves", "arcade": "machines"}

# food shops that may also open in the food court stalls
FOOD = ["icecream", "bakery"]

# id, name, unit, base price, weekly volatility, shock, pass-through
INGREDIENTS = [
    ("gold", "Gold & silver", "g", 62, 0.07, 0.5, 0.8),
    ("lenses", "Lenses & coatings", "unit", 6, 0.04, 0.3, 0.7),
    ("pharma", "Medicines & stock", "unit", 3, 0.03, 0.25, 0.9),
    ("beauty", "Cosmetic ingredients", "unit", 2.5, 0.04, 0.3, 0.7),
]

_CHK = ("checkout", "Checkout Counter", "Checkout time", 4.0, 0.94, "mul", 2, "s", 5000, 10)
_WINDOW = ("window", "Window Display", "Attraction", 0, 5, "add", 0, "%", 4500, 10)
_CASHIER = ("cashier", "Cashier", 800, 600, 2, 1200)

SHOPS = {
    "icecream": dict(
        items=[("vanilla", "Vanilla Scoop", 2.5, 0), ("choco", "Chocolate Scoop", 2.5, 0), ("strawberry", "Strawberry Scoop", 2.5, 0),
               ("cone", "Waffle Cone", 4, 0), ("sundae", "Sundae", 6, 3000), ("shake", "Milkshake", 5, 5000)],
        upgrades=[("tables", "Tables & Chairs", "Seats", 6, 3, "add", 0, "", 3000, 6),
                  ("freezer", "Freezer Display", "Flavours", 6, 2, "add", 0, "", 4500, 6),
                  ("scoop", "Scoop Station", "Serve time", 2.0, 0.94, "mul", 2, "s", 4000, 10),
                  ("decor", "Décor & Lighting", "Ambience", 0, 5, "add", 0, "%", 4000, 10)],
        staff=[("scooper", "Scooper", 700, 550, 3, 1100), _CASHIER],
        mix={"milk": .35, "sugar": .2, "cocoa": .1, "cups": .2, "power": .1, "pack": .05}),
    "bakery": dict(
        items=[("bread", "Fresh Bread", 3, 0), ("croissant", "Croissant", 3.5, 0), ("muffin", "Muffin", 3, 0),
               ("donut", "Donut", 2.5, 0), ("cake", "Cake Slice", 5, 3000), ("cookies", "Cookie Box", 8, 5000)],
        upgrades=[("tables", "Tables & Chairs", "Seats", 4, 2, "add", 0, "", 3000, 6),
                  ("display", "Pastry Display", "Display slots", 6, 3, "add", 0, "", 3500, 8),
                  ("oven", "Bakery Oven", "Bake time", 4.0, 0.94, "mul", 2, "s", 6500, 10),
                  ("decor", "Décor & Lighting", "Ambience", 0, 5, "add", 0, "%", 4000, 10)],
        staff=[("baker", "Baker", 1000, 800, 2, 1500), _CASHIER],
        mix={"flour": .35, "sugar": .1, "milk": .15, "pastry": .2, "power": .1, "pack": .1}),
    "shoes": dict(
        items=[("trainers", "Trainers", 65, 0), ("sandals", "Sandals", 30, 0), ("formal", "Formal Shoes", 80, 0),
               ("boots", "Boots", 95, 3000), ("running", "Running Shoes", 85, 5000), ("heels", "Heels", 75, 8000)],
        upgrades=[("racks", "Shoe Racks", "Display capacity", 16, 8, "add", 0, "", 4000, 8),
                  ("benches", "Try-on Benches", "Seats", 2, 1, "add", 0, "", 3500, 6), _CHK, _WINDOW],
        staff=[("assistant", "Shoe Assistant", 800, 650, 3, 1300), _CASHIER],
        mix={"leather": .25, "plastic": .2, "fabric": .15, "labor": .2, "pack": .1, "freight": .1}),
    "jewelry": dict(
        items=[("earrings", "Earrings", 70, 0), ("ring", "Silver Ring", 90, 0), ("bracelet", "Bracelet", 120, 0),
               ("chain", "Chain", 180, 3000), ("watch", "Watch", 260, 8000), ("goldring", "Gold Ring", 420, 12000)],
        upgrades=[("cases", "Glass Cases", "Display capacity", 8, 4, "add", 0, "", 9000, 8),
                  ("security", "Security System", "Theft loss", 6, 0.9, "mul", 1, "%", 12000, 8), _CHK,
                  ("lighting", "Showcase Lighting", "Attraction", 0, 5, "add", 0, "%", 8000, 10)],
        staff=[("adviser", "Jewellery Adviser", 1800, 1400, 3, 2400), _CASHIER, ("guard", "Security Guard", 1400, 1100, 1, 2000)],
        mix={"gold": .45, "metal": .15, "labor": .15, "pack": .05, "freight": .05}),
    "cosmetics": dict(
        items=[("lipstick", "Lipstick", 18, 0), ("nailpolish", "Nail Polish", 9, 0), ("haircare", "Hair Care", 15, 0),
               ("foundation", "Foundation", 28, 0), ("skincare", "Skincare Set", 42, 3000), ("perfume", "Perfume", 55, 6000)],
        upgrades=[("shelves", "Display Shelves", "Display capacity", 18, 9, "add", 0, "", 3800, 8),
                  ("testers", "Tester Stations", "Testers", 2, 1, "add", 0, "", 4500, 6), _CHK, _WINDOW],
        staff=[("advisor", "Beauty Advisor", 900, 700, 3, 1400), _CASHIER],
        mix={"beauty": .4, "plastic": .1, "pack": .2, "labor": .15, "freight": .15}),
    "books": dict(
        items=[("notebook", "Notebook", 5, 0), ("comic", "Comics", 8, 0), ("kids", "Children's Books", 10, 0),
               ("novel", "Novel", 14, 0), ("pens", "Pen Set", 9, 2000), ("textbook", "Textbook", 35, 4000)],
        upgrades=[("shelves", "Bookshelves", "Shelf space", 30, 15, "add", 0, "", 3500, 8),
                  ("reading", "Reading Corner", "Seats", 2, 2, "add", 0, "", 4500, 6), _CHK, _WINDOW],
        staff=[("clerk", "Bookseller", 800, 600, 3, 1200), _CASHIER],
        mix={"paper": .45, "labor": .15, "pack": .1, "freight": .2, "plastic": .1}),
    "pharmacy": dict(
        items=[("painrelief", "Pain Relief", 6, 0), ("coldflu", "Cold & Flu", 8, 0), ("firstaid", "First Aid Kit", 12, 0),
               ("vitamins", "Vitamins", 14, 0), ("babycare", "Baby Care", 16, 4000), ("skincare", "Skin Care", 20, 6000)],
        upgrades=[("shelves", "Medicine Shelves", "Stock capacity", 24, 12, "add", 0, "", 4500, 8),
                  ("fridge", "Cold Chain Fridge", "Fresh stock", 0, 10, "add", 0, "%", 7000, 8),
                  ("counter", "Dispensing Counter", "Service time", 5.0, 0.94, "mul", 2, "s", 6000, 10),
                  ("waiting", "Waiting Area", "Comfort", 0, 4, "add", 0, "%", 4000, 8)],
        staff=[("pharmacist", "Pharmacist", 2200, 1800, 2, 3000), ("assistant", "Assistant", 800, 650, 2, 1300)],
        mix={"pharma": .6, "pack": .1, "power": .05, "labor": .1, "freight": .15}),
    "optical": dict(
        items=[("frames", "Frames", 90, 0), ("sunglasses", "Sunglasses", 75, 0), ("contacts", "Contact Lenses", 35, 0),
               ("eyetest", "Eye Test", 15, 0), ("lenses", "Prescription Lenses", 120, 0), ("premium", "Premium Lenses", 260, 8000)],
        upgrades=[("displays", "Frame Displays", "Display capacity", 20, 10, "add", 0, "", 5000, 8),
                  ("exam", "Exam Rooms", "Exam rooms", 1, 1, "add", 0, "", 14000, 4),
                  ("lab", "Lens Lab", "Lens time", 6.0, 0.94, "mul", 2, "s", 12000, 10), _WINDOW],
        staff=[("optometrist", "Optometrist", 3000, 2400, 2, 3800), ("assistant", "Optical Assistant", 900, 700, 2, 1400)],
        mix={"lenses": .35, "plastic": .15, "metal": .15, "labor": .2, "pack": .05, "freight": .1}),
    "mobile": dict(
        items=[("screenguard", "Screen Guard", 8, 0), ("cable", "Cable", 6, 0), ("case", "Phone Case", 10, 0),
               ("charger", "Charger", 12, 0), ("earphones", "Earphones", 20, 0), ("powerbank", "Power Bank", 25, 3000),
               ("speaker", "Speaker", 40, 5000)],
        upgrades=[("walls", "Accessory Walls", "Display capacity", 14, 7, "add", 0, "", 6000, 8),
                  ("repair", "Repair Bench", "Repair benches", 1, 1, "add", 0, "", 9000, 4), _CHK, _WINDOW],
        staff=[("associate", "Sales Associate", 900, 700, 3, 1400), ("technician", "Repair Technician", 2000, 1600, 1, 2800)],
        mix={"chips": .15, "screens": .1, "battery": .2, "plastic": .2, "pack": .1, "freight": .1, "labor": .15}),
    "sports": dict(
        items=[("jersey", "Jersey", 40, 0), ("trainers", "Trainers", 75, 0), ("ball", "Ball", 20, 0),
               ("yogamat", "Yoga Mat", 22, 0), ("gymbag", "Gym Bag", 35, 3000), ("racket", "Racket", 60, 5000),
               ("tracksuit", "Tracksuit", 70, 8000)],
        upgrades=[("racks", "Racks & Shelves", "Display capacity", 24, 12, "add", 0, "", 6500, 8),
                  ("fitting", "Fitting Rooms", "Fitting rooms", 2, 1, "add", 0, "", 7000, 5), _CHK, _WINDOW],
        staff=[("assistant", "Sports Assistant", 900, 700, 3, 1400), _CASHIER, ("coach", "Fitting Coach", 1600, 1300, 1, 2400)],
        mix={"fabric": .3, "plastic": .2, "leather": .1, "labor": .15, "pack": .1, "freight": .15}),
    "salon": dict(
        items=[("haircut", "Haircut", 18, 0), ("shave", "Shave & Trim", 10, 0), ("manicure", "Manicure", 20, 0),
               ("facial", "Facial", 35, 0), ("colour", "Hair Colour", 45, 3000), ("massage", "Massage", 50, 6000),
               ("spapack", "Spa Package", 90, 12000)],
        upgrades=[("chairs", "Styling Chairs", "Chairs", 3, 1, "add", 0, "", 7000, 8),
                  ("basins", "Wash Basins", "Basins", 2, 1, "add", 0, "", 6000, 6),
                  ("dryers", "Dryers & Tools", "Service time", 4.0, 0.94, "mul", 2, "s", 6500, 10),
                  ("decor", "Décor & Lighting", "Ambience", 0, 5, "add", 0, "%", 5000, 10)],
        staff=[("stylist", "Stylist", 1500, 1200, 4, 2200), ("therapist", "Therapist", 1800, 1400, 2, 2600),
               ("reception", "Receptionist", 900, 700, 2, 1300)],
        mix={"beauty": .3, "labor": .35, "linen": .1, "water": .1, "power": .1, "clean": .05}),
    "homedecor": dict(
        items=[("frame", "Photo Frame", 12, 0), ("cushion", "Cushions", 14, 0), ("vase", "Vase", 22, 0),
               ("clock", "Wall Clock", 25, 0), ("lamp", "Lamp", 35, 0), ("curtain", "Curtains", 40, 3000), ("rug", "Rug", 85, 6000)],
        upgrades=[("shelves", "Display Shelves", "Display capacity", 22, 11, "add", 0, "", 5500, 8),
                  ("showroom", "Showroom Corner", "Showroom sets", 1, 1, "add", 0, "", 9000, 5), _CHK, _WINDOW],
        staff=[("assistant", "Sales Assistant", 850, 650, 3, 1300), _CASHIER, ("designer", "Interior Advisor", 1200, 950, 2, 1900)],
        mix={"goods": .3, "metal": .15, "fabric": .15, "paint": .1, "plastic": .1, "pack": .1, "freight": .1}),
    "arcade": dict(
        items=[("racing", "Racing Cabinet", 3, 0), ("shooter", "Shooter Game", 2, 0), ("claw", "Claw Machine", 2, 0),
               ("tokens", "Token Pack", 10, 0), ("vr", "VR Ride", 8, 5000), ("party", "Party Package", 60, 10000)],
        upgrades=[("machines", "Arcade Machines", "Machines", 8, 3, "add", 0, "", 9000, 10),
                  ("prizes", "Prize Counter", "Prize slots", 6, 3, "add", 0, "", 6000, 6),
                  ("dispenser", "Token Dispensers", "Service time", 3.0, 0.94, "mul", 2, "s", 7000, 10),
                  ("neon", "Neon Lighting", "Attraction", 0, 5, "add", 0, "%", 8000, 10)],
        staff=[("attendant", "Attendant", 800, 650, 3, 1300), ("technician", "Technician", 1800, 1400, 1, 2600)],
        mix={"power": .35, "parts": .25, "goods": .15, "labor": .15, "clean": .1}),
}
