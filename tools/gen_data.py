"""Generate src/data/*.json (floors, shops, categories) from compact specs.

Edit the specs below, run `python tools/gen_data.py`, then `npx prettier --write src/data`.
The JSON files are the source of truth at runtime; this script just keeps them consistent
(waypoint graphs are derived from unit positions so doors always connect to a lane).
"""
import json
import pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "data"
SIZE = {"S": (128, 128), "M": (192, 128), "W": (256, 128), "L": (192, 192), "XL": (256, 256)}

# ------------------------------------------------------------------ categories
# id, name, minSize, model, avgTicket, conversion, cogs, visitSeconds, color, buildCost
CATEGORIES = [
    ("clothing", "Clothing", "S", "retail", 60, 0.35, 0.40, 6, "#E86FA8", 22000),
    ("toys", "Toys", "S", "retail", 45, 0.30, 0.45, 5, "#FF9F43", 20000),
    ("cafe", "Café", "S", "retail", 15, 0.60, 0.25, 3, "#A0704B", 25000),
    ("electronics", "Electronics", "M", "retail", 400, 0.14, 0.70, 8, "#2D9CDB", 90000),
    ("restaurant", "Restaurant", "M", "retail", 80, 0.40, 0.35, 12, "#EB5757", 80000),
    ("supermarket", "Supermarket", "L", "retail", 130, 0.70, 0.70, 10, "#27AE60", 200000),
    ("gym", "Gym", "L", "membership", 300, 0.10, 0.10, 8, "#9B51E0", 180000),
    ("cinema", "Cinema", "XL", "retail", 70, 0.50, 0.20, 20, "#333F66", 500000),
    ("hotel", "Hotel", "XL", "rooms", 900, 0.40, 0.25, 10, "#C79A3B", 800000),
]

# ----------------------------------------------------------------------- shops
# items:    (id, name, price, unlockCost)           unlockCost 0 = available from the start
# upgrades: (id, name, stat, base, step, mode, digits, unit, baseCost, maxLevel)   mode add|mul
# staff:    (id, name, hireCost, monthlySalary, maxCount, skillUpgradeBaseCost)
SHOPS = {
    "cafe": dict(
        items=[("espresso", "Espresso", 3, 0), ("americano", "Americano", 3.5, 0), ("cappuccino", "Cappuccino", 4.5, 0),
               ("latte", "Latte", 5, 0), ("mocha", "Mocha", 5.5, 3000), ("coldbrew", "Cold Brew", 6, 6000)],
        upgrades=[("tables", "Tables & Chairs", "Seats", 8, 4, "add", 0, "", 4000, 8),
                  ("machine", "Espresso Machine", "Brew time", 3.0, 0.94, "mul", 2, "s", 6000, 10),
                  ("display", "Pastry Display", "Display slots", 4, 2, "add", 0, "", 3500, 8),
                  ("decor", "Décor & Lighting", "Ambience", 0, 5, "add", 0, "%", 5000, 10)],
        staff=[("barista", "Barista", 1000, 800, 3, 1500), ("cashier", "Cashier", 800, 600, 2, 1200), ("cleaner", "Cleaner", 600, 500, 1, 1000)]),
    "clothing": dict(
        items=[("tshirt", "T-Shirt", 20, 0), ("jeans", "Jeans", 45, 0), ("dress", "Dress", 60, 0),
               ("jacket", "Jacket", 90, 3000), ("sneakers", "Sneakers", 80, 6000), ("handbag", "Handbag", 110, 10000)],
        upgrades=[("racks", "Racks & Shelves", "Display capacity", 20, 10, "add", 0, "", 4000, 8),
                  ("fitting", "Fitting Rooms", "Fitting rooms", 2, 1, "add", 0, "", 6000, 5),
                  ("checkout", "Checkout Counter", "Checkout time", 4.0, 0.94, "mul", 2, "s", 5000, 10),
                  ("window", "Window Display", "Attraction", 0, 5, "add", 0, "%", 4500, 10)],
        staff=[("assistant", "Sales Assistant", 900, 700, 3, 1400), ("cashier", "Cashier", 800, 600, 2, 1200), ("stylist", "Stylist", 1500, 1200, 1, 2200)]),
    "toys": dict(
        items=[("plush", "Plush Toy", 12, 0), ("blocks", "Building Blocks", 25, 0), ("figure", "Action Figure", 18, 0),
               ("puzzle", "Puzzle", 15, 0), ("rccar", "RC Car", 40, 4000), ("boardgame", "Board Game", 30, 6000)],
        upgrades=[("shelves", "Toy Shelves", "Display capacity", 24, 12, "add", 0, "", 3800, 8),
                  ("corner", "Play Corner", "Kids at once", 2, 2, "add", 0, "", 5500, 6),
                  ("checkout", "Checkout Counter", "Checkout time", 4.0, 0.94, "mul", 2, "s", 4800, 10),
                  ("window", "Window Display", "Attraction", 0, 5, "add", 0, "%", 4200, 10)],
        staff=[("advisor", "Toy Advisor", 850, 650, 3, 1300), ("cashier", "Cashier", 800, 600, 2, 1200)]),
    "electronics": dict(
        items=[("earbuds", "Earbuds", 60, 0), ("phone", "Phone", 450, 0), ("smartwatch", "Smartwatch", 220, 0),
               ("tablet", "Tablet", 380, 8000), ("laptop", "Laptop", 900, 15000), ("tv", "Smart TV", 700, 20000)],
        upgrades=[("tables", "Display Tables", "Display capacity", 12, 6, "add", 0, "", 12000, 8),
                  ("demo", "Demo Stations", "Demo stations", 2, 1, "add", 0, "", 15000, 6),
                  ("security", "Security System", "Theft loss", 8, 0.9, "mul", 1, "%", 14000, 8),
                  ("checkout", "Checkout Counter", "Checkout time", 5.0, 0.94, "mul", 2, "s", 9000, 10)],
        staff=[("expert", "Sales Expert", 2500, 1800, 3, 3000), ("cashier", "Cashier", 1200, 900, 2, 1800), ("technician", "Technician", 2800, 2200, 1, 3500)]),
    "restaurant": dict(
        items=[("burger", "Burger", 12, 0), ("pasta", "Pasta", 14, 0), ("pizza", "Pizza", 16, 0), ("salad", "Salad", 9, 0),
               ("steak", "Steak", 28, 6000), ("dessert", "Dessert", 8, 3000), ("softdrink", "Soft Drink", 3, 0)],
        upgrades=[("tables", "Tables & Chairs", "Seats", 16, 6, "add", 0, "", 8000, 8),
                  ("kitchen", "Kitchen Equipment", "Cooking time", 6.0, 0.94, "mul", 2, "s", 14000, 10),
                  ("decor", "Décor & Lighting", "Ambience", 0, 5, "add", 0, "%", 9000, 10),
                  ("vent", "Ventilation", "Comfort", 0, 4, "add", 0, "%", 7000, 8)],
        staff=[("chef", "Chef", 2000, 1600, 3, 2800), ("waiter", "Waiter", 1000, 800, 4, 1500), ("cashier", "Cashier", 900, 700, 2, 1300), ("cleaner", "Cleaner", 700, 550, 2, 1000)]),
    "supermarket": dict(
        items=[("produce", "Fruit & Veg", 6, 0), ("dairy", "Dairy", 5, 0), ("bakery", "Bakery", 4, 0), ("snacks", "Snacks", 3, 0),
               ("drinks", "Drinks", 3, 5000), ("frozen", "Frozen Food", 8, 9000)],
        upgrades=[("shelves", "Shelving", "Stock capacity", 200, 80, "add", 0, "", 15000, 8),
                  ("lanes", "Checkout Lanes", "Lanes", 2, 1, "add", 0, "", 22000, 5),
                  ("cold", "Cold Storage", "Fresh stock", 0, 10, "add", 0, "%", 18000, 8),
                  ("carts", "Shopping Carts", "Basket size", 0, 6, "add", 0, "%", 10000, 10)],
        staff=[("cashier", "Cashier", 1000, 800, 4, 1500), ("stocker", "Stock Clerk", 900, 700, 3, 1300), ("security", "Security", 1400, 1100, 2, 2000)]),
    "gym": dict(
        items=[("daypass", "Day Pass", 10, 0), ("monthly", "Monthly Plan", 45, 0), ("yoga", "Yoga Class", 15, 3000),
               ("trainer", "Personal Trainer", 40, 8000), ("sauna", "Sauna", 12, 12000), ("locker", "Locker", 3, 0)],
        upgrades=[("treadmills", "Treadmills", "Machines", 6, 2, "add", 0, "", 20000, 8),
                  ("weights", "Free Weights", "Weight racks", 2, 1, "add", 0, "", 14000, 6),
                  ("studio", "Studio Room", "Class size", 10, 4, "add", 0, "", 16000, 6),
                  ("showers", "Showers & Lockers", "Comfort", 0, 5, "add", 0, "%", 12000, 8)],
        staff=[("trainer", "Trainer", 1800, 1500, 3, 2600), ("reception", "Receptionist", 900, 700, 2, 1300), ("cleaner", "Cleaner", 700, 550, 2, 1000)]),
    "cinema": dict(
        items=[("standard", "Standard Ticket", 12, 0), ("threed", "3D Ticket", 16, 0), ("vip", "VIP Seat", 24, 20000),
               ("popcorn", "Popcorn", 6, 0), ("combo", "Combo Meal", 11, 6000), ("soda", "Soda", 4, 0)],
        upgrades=[("seats", "Seating", "Seats", 120, 20, "add", 0, "", 40000, 8),
                  ("screen", "Screen & Sound", "Quality", 0, 6, "add", 0, "%", 60000, 10),
                  ("lobby", "Lobby Décor", "Ambience", 0, 5, "add", 0, "%", 30000, 10),
                  ("stand", "Concession Stand", "Serve time", 5.0, 0.94, "mul", 2, "s", 25000, 10)],
        staff=[("seller", "Ticket Seller", 1200, 900, 3, 1700), ("projectionist", "Projectionist", 2500, 2000, 2, 3200), ("concession", "Concession Staff", 1000, 800, 3, 1500), ("usher", "Usher", 900, 700, 2, 1300)]),
    "hotel": dict(
        items=[("standard", "Standard Room", 90, 0), ("deluxe", "Deluxe Room", 140, 20000), ("suite", "Suite", 260, 50000),
               ("breakfast", "Breakfast", 12, 0), ("spa", "Spa", 60, 30000), ("pickup", "Airport Pickup", 25, 8000)],
        upgrades=[("rooms", "More Rooms", "Rooms", 10, 4, "add", 0, "", 60000, 8),
                  ("beds", "Beds & Furniture", "Comfort", 0, 5, "add", 0, "%", 40000, 10),
                  ("lobby", "Reception & Lobby", "Check-in time", 6.0, 0.94, "mul", 2, "s", 35000, 10),
                  ("pool", "Pool & Spa", "Prestige", 0, 4, "add", 0, "%", 70000, 8)],
        staff=[("reception", "Receptionist", 1500, 1200, 3, 2200), ("housekeeper", "Housekeeper", 1000, 800, 5, 1500), ("bellhop", "Bellhop", 900, 700, 2, 1300), ("manager", "Manager", 3500, 3000, 1, 4500)]),
}


def shops_json():
    out = {}
    for cat, s in SHOPS.items():
        out[cat] = {
            "items": [dict(id=i, name=n, price=p, unlockCost=u) for i, n, p, u in s["items"]],
            "upgrades": [dict(id=i, name=n, stat=st, base=b, step=sp, mode=m, digits=d, unit=un, baseCost=c, maxLevel=ml)
                         for i, n, st, b, sp, m, d, un, c, ml in s["upgrades"]],
            "staff": [dict(id=i, name=n, hireCost=h, salary=sl, maxCount=mc, upgradeCost=uc) for i, n, h, sl, mc, uc in s["staff"]],
            "capacityUpgrade": CAPACITY[cat],
        }
    return out


def categories_json():
    keys = ["id", "name", "minSize", "model", "avgTicket", "conversion", "cogs", "visitSeconds", "color", "buildCost"]
    out = [dict(zip(keys, row)) for row in CATEGORIES]
    for c in out:
        if c["id"] == "restaurant":
            c["foodCourtOnly"] = True  # real restaurants only open in the food court
            c["hasCuisine"] = True  # and the owner picks what kind of food it serves
    return out


# A restaurant serves one cuisine, chosen when it is built or leased.
# id, name, colour, ticketMult (spend per customer vs. the category average), appeal (pull on shoppers), items
CUISINES = [
    ("biryani", "Biryani House", "#D9822B", 1.10, 1.10,
     [("chickenbiryani", "Chicken Biryani", 14, 0), ("muttonbiryani", "Mutton Biryani", 18, 0), ("vegbiryani", "Veg Biryani", 10, 0),
      ("raita", "Raita", 3, 0), ("kebab", "Seekh Kebab", 9, 3000), ("gulabjamun", "Gulab Jamun", 5, 6000)]),
    ("friedchicken", "Fried Chicken", "#E4572E", 0.85, 1.20,
     [("wings", "Crispy Wings", 9, 0), ("bucket", "Chicken Bucket", 22, 0), ("chickburger", "Chicken Burger", 8, 0),
      ("fries", "Fries", 4, 0), ("tenders", "Spicy Tenders", 12, 3000), ("cola", "Cola", 3, 0)]),
    ("pizza", "Pizzeria", "#D64545", 1.00, 1.10,
     [("margherita", "Margherita", 12, 0), ("pepperoni", "Pepperoni", 15, 0), ("veggie", "Veggie Supreme", 14, 0),
      ("garlicbread", "Garlic Bread", 5, 0), ("pasta", "Pasta", 13, 3000), ("tiramisu", "Tiramisu", 7, 6000)]),
    ("burger", "Burger Joint", "#F2A93B", 0.85, 1.15,
     [("classic", "Classic Burger", 9, 0), ("cheese", "Cheese Burger", 10, 0), ("double", "Double Patty", 14, 0),
      ("burgerfries", "Fries", 4, 0), ("shake", "Milkshake", 6, 3000), ("rings", "Onion Rings", 5, 3000)]),
    ("noodles", "Noodle Bar", "#C23B3B", 0.95, 1.00,
     [("chowmein", "Chow Mein", 9, 0), ("ramen", "Ramen", 12, 0), ("friedrice", "Fried Rice", 8, 0),
      ("dumplings", "Dumplings", 7, 0), ("springrolls", "Spring Rolls", 5, 3000), ("manchurian", "Manchurian", 10, 6000)]),
    ("dosa", "South Indian", "#6BA43A", 0.80, 1.00,
     [("masaladosa", "Masala Dosa", 6, 0), ("idli", "Idli Sambar", 5, 0), ("vada", "Medu Vada", 4, 0),
      ("filtercoffee", "Filter Coffee", 2, 0), ("thali", "Full Thali", 12, 3000), ("uttapam", "Uttapam", 6, 3000)]),
    ("sushi", "Sushi Bar", "#2D6A9F", 1.50, 0.90,
     [("salmonroll", "Salmon Roll", 14, 0), ("nigiri", "Nigiri Set", 18, 0), ("miso", "Miso Soup", 4, 0),
      ("tempura", "Tempura", 10, 3000), ("bento", "Bento Box", 22, 6000), ("matcha", "Matcha Ice Cream", 6, 6000)]),
]


def cuisines_json():
    return [dict(id=i, name=n, color=c, ticketMult=t, appeal=a,
                 items=[dict(id=ii, name=nn, price=pp, unlockCost=uu) for ii, nn, pp, uu in items])
            for i, n, c, t, a, items in CUISINES]


# ---------------------------------------------------------------------- floors
# The mall is one hall: shops sit flush against each other (shared walls) around open concourses.
# There is no lane graph: shoppers walk anywhere that is not inside a shop and aim for each shop's door.
CAPACITY = {  # which upgrade is the shop's capacity (its base comes from the generated layout)
    "cafe": "tables", "clothing": "racks", "toys": "shelves", "electronics": "tables", "restaurant": "tables",
    "supermarket": "shelves", "gym": "treadmills", "cinema": "seats", "hotel": "rooms",
}


def floor(level, fid, name, w, h, building_h, units, props, unlock_cost, entrance=None, food_court=False, zones=None, rent_mult=1.0):
    """units: (name, x, y, size, facing, unlockCost, status, category[, only])."""
    unit_out = []
    for (n, x, y, size, facing, cost, status, cat, *rest) in units:
        u = dict(id=f"F{level}-{n}", x=x, y=y, size=size, facing=facing, unlockCost=cost, initial=dict(status=status, category=cat))
        if rest:
            u["only"] = rest[0]
        unit_out.append(u)
    data = dict(id=fid, name=name, level=level, unlockCost=unlock_cost, width=w, height=h,
                building=dict(w=w, h=building_h), units=unit_out, props=props)
    data["rentMult"] = rent_mult
    if entrance:
        data["entrance"] = entrance
    if food_court:
        data["foodCourt"] = True
    if zones:
        data["zones"] = zones
    return data


def plants(y, xs, w=40):
    return [dict(key="plant", x=x, y=y, w=w) for x in xs]


# Mall floor plan (768 px = 12 tiles wide). Real mall principles used here:
#  * double-loaded concourses: two rows of shops back to back, doors on opposite sides (one row faces north, the other south)
#  * a central cross passage and an atrium with the fountain where the concourses meet
#  * anchors (big L units) at the far corners, small units flank the entrance lobby and face it
#  * food court on the top floor: restaurants face a shared seating hall with tables and chairs
W = 768
ROW_B, ROW_C, ATRIUM, ROW_E = 228, 356, 484, 668


def mid_rows(level, names, costs, left_b=("M", "S"), right_b=("S", "M"), left_c=("S", "M"), right_c=("M", "S"), status0=None):
    """Two back-to-back rows (B faces north, C faces south) with a 128 px cross passage in the middle.
    Each side of the passage holds one S (128) and one M (192) unit, in a different order per row, so the frontage
    sizes differ from shop to shop."""
    def side(sizes, x0):
        out, x = [], x0
        for sz in sizes:
            out.append((x, sz))
            x += SIZE[sz][0]
        return out
    cells = (
        [(ROW_B, "N", x, sz) for x, sz in side(left_b, 0)] + [(ROW_B, "N", x, sz) for x, sz in side(right_b, 448)]
        + [(ROW_C, "S", x, sz) for x, sz in side(left_c, 0)] + [(ROW_C, "S", x, sz) for x, sz in side(right_c, 448)]
    )
    units = []
    for i, (y, facing, x, sz) in enumerate(cells):
        st = "empty" if (status0 and i == 0) else "locked"
        units.append((names[i], x, y, sz, facing, costs[i], st, None))
    return units


F1_UNITS = (
    [("A1", 0, 0, "S", "S", 0, "owned", "cafe"), ("A2", 128, 0, "S", "S", 0, "leased", "clothing"),
     ("A3", 256, 0, "S", "S", 0, "empty", None), ("A4", 384, 0, "S", "S", 0, "empty", None),
     ("A5", 512, 0, "W", "S", 8000, "locked", None)]
    + mid_rows(1, ["B1", "B2", "B3", "B4", "C1", "C2", "C3", "C4"], [0, 5000, 6000, 15000, 20000, 25000, 25000, 30000], status0=True)
    # bottom row: anchors in the corners, two small shops flank the entrance lobby and face it
    + [("E1", 0, ROW_E, "L", "N", 40000, "locked", None), ("E2", 192, 732, "S", "E", 20000, "locked", None),
       ("E3", 448, 732, "S", "W", 20000, "locked", None), ("E4", 576, ROW_E, "L", "N", 60000, "locked", None)]
)

F1 = floor(
    1, "floor1", "Ground Floor", W, 980, 860, F1_UNITS,
    plants(150, [60, 250, 470, 690]) + plants(372, [336, 392], 30) + plants(372, [8], 30)
    + [dict(key="bench", x=120, y=160, w=56), dict(key="bench", x=592, y=160, w=56),
       dict(key="fountain", x=324, y=506, w=120), dict(key="escalator", x=470, y=520, w=64),
       dict(key="info-desk", x=352, y=692, w=64)]
    + plants(530, [120, 220, 560, 640], 40) + plants(790, [336, 392], 30),
    0, entrance=dict(x=320, y=838, w=128, h=22),
)

F2_UNITS = (
    [("D1", 0, 0, "M", "S", 0, "empty", None), ("D2", 192, 0, "W", "S", 30000, "locked", None),
     ("D3", 448, 0, "S", "S", 30000, "locked", None), ("D4", 576, 0, "M", "S", 45000, "locked", None)]
    + mid_rows(2, ["E1", "E2", "E3", "E4", "G1", "G2", "G3", "G4"], [50000, 40000, 40000, 55000, 60000, 45000, 45000, 65000],
               left_b=("S", "M"), right_b=("M", "S"), left_c=("M", "S"), right_c=("S", "M"))
    + [("H1", 0, ROW_E, "L", "N", 90000, "locked", None), ("H2", 192, 732, "S", "E", 40000, "locked", None),
       ("H3", 448, 732, "S", "W", 40000, "locked", None), ("H4", 576, ROW_E, "L", "N", 120000, "locked", None)]
)

F2 = floor(
    2, "floor2", "Fashion & Fitness", W, 860, 860, F2_UNITS,
    plants(150, [60, 250, 470, 690]) + plants(372, [336, 392], 30)
    + [dict(key="bench", x=120, y=160, w=56), dict(key="bench", x=592, y=160, w=56),
       dict(key="kids-area", x=316, y=500, w=136), dict(key="escalator", x=352, y=760, w=64)]
    + plants(530, [120, 220, 560, 640], 40),
    100000, rent_mult=0.8,
)

# food court: restaurants (and cafes) around a shared seating hall
FC_Y0, FC_Y1 = 128, 384
SEATS = [dict(key="diningset", x=24 + i * 96 + (48 if r % 2 else 0), y=y, w=52)
         for r, y in enumerate([168, 256]) for i in range(8 if r % 2 == 0 else 7)]
FOOD = ["restaurant", "cafe"]
F3_UNITS = (
    [("R1", 0, 0, "W", "S", 0, "empty", None, FOOD), ("R2", 256, 0, "S", "S", 60000, "locked", None, FOOD),
     ("R3", 384, 0, "M", "S", 80000, "locked", None, FOOD), ("R4", 576, 0, "M", "S", 100000, "locked", None, FOOD)]
    + [("R5", 0, FC_Y1, "M", "N", 70000, "locked", None, FOOD), ("R6", 192, FC_Y1, "S", "N", 80000, "locked", None, FOOD),
       ("R7", 448, FC_Y1, "S", "N", 90000, "locked", None, FOOD), ("R8", 576, FC_Y1, "M", "N", 110000, "locked", None, FOOD)]
    + [("K1", 0, 512, "M", "S", 50000, "locked", None), ("K2", 192, 512, "S", "S", 55000, "locked", None),
       ("K3", 448, 512, "S", "S", 55000, "locked", None), ("K4", 576, 512, "M", "S", 65000, "locked", None)]
    + [("P1", 0, 740, "XL", "N", 250000, "locked", None), ("P2", 256, 868, "S", "N", 60000, "locked", None),
       ("P3", 384, 868, "S", "N", 60000, "locked", None), ("P4", 512, 740, "XL", "N", 300000, "locked", None)]
)

F3 = floor(
    3, "floor3", "Food Court & Cinema", W, 996, 996, F3_UNITS,
    SEATS + plants(138, [8], 30) + plants(138, [730], 30) + plants(344, [8], 30) + plants(344, [730], 30)
    + [dict(key="bench", x=120, y=660, w=56), dict(key="bench", x=592, y=660, w=56), dict(key="escalator", x=352, y=700, w=64)]
    + plants(650, [250, 470, 690, 60], 40) + plants(780, [270, 440], 40),
    300000, food_court=True, rent_mult=0.85,
    zones=[dict(kind="foodcourt", x=0, y=FC_Y0, w=W, h=FC_Y1 - FC_Y0, label="FOOD COURT")],
)


def write(name, data):
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print("wrote", name)


if __name__ == "__main__":
    write("categories.json", categories_json())
    write("shops.json", shops_json())
    write("cuisines.json", cuisines_json())
    write("floor1.json", F1)
    write("floor2.json", F2)
    write("floor3.json", F3)
