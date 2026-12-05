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
    ("clothing", "Clothing", "S", "retail", 72, 0.35, 0.5, 6, "#E86FA8", 22000),
    ("toys", "Toys", "S", "retail", 55, 0.30, 0.55, 5, "#FF9F43", 20000),
    ("cafe", "Café", "S", "retail", 15, 0.60, 0.25, 3, "#A0704B", 25000),
    ("electronics", "Electronics", "M", "retail", 400, 0.14, 0.70, 8, "#2D9CDB", 90000),
    ("restaurant", "Restaurant", "M", "retail", 76, 0.40, 0.32, 12, "#EB5757", 80000),
    ("supermarket", "Supermarket", "L", "retail", 130, 0.70, 0.70, 10, "#27AE60", 200000),
    ("gym", "Gym", "L", "membership", 360, 0.10, 0.10, 8, "#9B51E0", 180000),
    ("cinema", "Cinema", "XL", "retail", 95, 0.50, 0.20, 20, "#333F66", 500000),
    ("hotel", "Hotel", "XL", "rooms", 960, 0.40, 0.25, 10, "#C79A3B", 800000),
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

# ------------------------------------------------------------------ supplies
# Shops buy ingredients on a market whose prices move every week (src/core/market.ts).
# Researched cost structures (see docs/02-economy.md section 2e): fabric is ~50-60 % of a garment's cost but raw
# cotton passes through weakly (McKinsey); resin is a modest share of a toy next to labour, other materials and freight;
# a phone's parts are chipset ~35 %, display ~18 %, camera ~14 %, memory ~11 %, casing ~8 % (Counterpoint, S23 Ultra);
# restaurant food cost is ~28-35 % of sales, higher for sushi/steak (NRA); grocery produce loses 3-8 % to shrink (McKinsey);
# a cinema's film rental is 20-55 % of ticket sales while concessions cost ~15-20 %; a hotel room's cost is mostly
# housekeeping, laundry, amenities and utilities (CPOR); a gym's variable costs are mainly power and upkeep.
# id, name, unit, base price per unit, weekly volatility, shortage-spike size, pass-through (how much of a raw-price move reaches the product)
INGREDIENTS = [
    ("beans", "Coffee beans", "kg", 18, 0.07, 0.8, 0.8), ("milk", "Milk", "L", 1.1, 0.04, 0.35, 0.9),
    ("sugar", "Sugar & syrup", "kg", 1.6, 0.04, 0.3, 0.8), ("cups", "Cups & lids", "100", 6, 0.02, 0.2, 0.6),
    ("water", "Water & utilities", "unit", 1, 0.03, 0.3, 1.0), ("cocoa", "Cocoa", "kg", 8, 0.07, 0.6, 0.8),
    ("pastry", "Pastry supplies", "kg", 3.5, 0.05, 0.3, 0.8),
    ("rice", "Rice", "kg", 1.4, 0.04, 0.3, 0.85), ("chicken", "Chicken", "kg", 4.5, 0.08, 0.35, 0.9),
    ("mutton", "Mutton", "kg", 11, 0.06, 0.3, 0.9), ("beef", "Beef", "kg", 9, 0.07, 0.3, 0.9),
    ("fish", "Seafood", "kg", 14, 0.10, 0.4, 0.9), ("veg", "Vegetables", "kg", 1.5, 0.12, 0.5, 0.9),
    ("flour", "Flour & dough", "kg", 0.9, 0.04, 0.3, 0.85), ("cheese", "Cheese", "kg", 7, 0.06, 0.35, 0.9),
    ("spices", "Spices", "kg", 14, 0.06, 0.5, 0.8), ("oil", "Cooking oil", "L", 2.2, 0.07, 0.4, 0.85),
    ("noodles", "Noodles", "kg", 1.8, 0.04, 0.25, 0.8), ("lentils", "Lentils & batter", "kg", 1.6, 0.05, 0.3, 0.8),
    ("pack", "Packaging", "100", 5, 0.02, 0.2, 0.6), ("paper", "Paper & board", "kg", 1.1, 0.05, 0.3, 0.7),
    ("fabric", "Cotton & fabric", "m", 6, 0.05, 0.3, 0.3), ("trims", "Thread & trims", "kg", 3, 0.04, 0.25, 0.6),
    ("dye", "Dye & finishing", "L", 4, 0.04, 0.25, 0.6), ("leather", "Leather", "m", 14, 0.06, 0.35, 0.5),
    ("plastic", "Plastic resin", "kg", 1.8, 0.06, 0.4, 0.5), ("stuffing", "Stuffing", "kg", 2, 0.04, 0.25, 0.6),
    ("paint", "Paint", "L", 5, 0.04, 0.25, 0.6),
    ("chips", "Processor chips", "unit", 25, 0.10, 0.7, 0.7), ("memory", "Memory chips", "unit", 14, 0.12, 0.7, 0.8),
    ("screens", "Screens", "unit", 30, 0.08, 0.5, 0.6), ("camera", "Camera modules", "unit", 18, 0.06, 0.4, 0.7),
    ("battery", "Batteries", "unit", 9, 0.07, 0.5, 0.7), ("metal", "Metal & casings", "kg", 3, 0.05, 0.3, 0.6),
    ("goods", "Wholesale goods", "unit", 1, 0.04, 0.3, 0.9), ("fresh", "Fresh produce", "kg", 1.2, 0.10, 0.5, 1.0),
    ("power", "Electricity", "kWh", 0.14, 0.06, 0.4, 1.0), ("clean", "Cleaning supplies", "unit", 2, 0.03, 0.2, 0.7),
    ("parts", "Equipment parts", "unit", 20, 0.05, 0.3, 0.6), ("film", "Film licences", "unit", 30, 0.03, 0.2, 0.3),
    ("snacks", "Snacks & cola", "unit", 1.2, 0.05, 0.3, 0.8), ("linen", "Linen & towels", "unit", 5, 0.03, 0.2, 0.6),
    ("toiletries", "Toiletries", "unit", 1.5, 0.03, 0.2, 0.7), ("hfood", "Hotel food", "unit", 2.5, 0.05, 0.3, 0.85),
    ("labor", "Staff wages", "hr", 6, 0.012, 0.1, 1.0), ("freight", "Freight & shipping", "carton", 3, 0.08, 0.6, 1.0),
    ("fuel", "Fuel", "L", 1.3, 0.08, 0.5, 1.0),
]


def norm(mix):
    """Weights to shares that add up to exactly 1."""
    total = sum(mix.values())
    return {k: round(v / total, 4) for k, v in mix.items()}


# Default mix of a shop type (used by products without their own).
MIX = {
    "cafe": {"beans": .3, "milk": .25, "sugar": .1, "cups": .15, "water": .1, "pastry": .1},
    "clothing": {"fabric": .45, "trims": .12, "dye": .1, "labor": .18, "pack": .07, "freight": .08},
    "toys": {"labor": .2, "plastic": .15, "stuffing": .1, "paint": .08, "metal": .1, "chips": .07, "pack": .15, "freight": .15},
    "electronics": {"chips": .3, "screens": .2, "memory": .1, "camera": .08, "battery": .08, "metal": .08, "labor": .06, "pack": .04, "freight": .06},
    "restaurant": {"veg": .25, "chicken": .2, "rice": .15, "oil": .1, "spices": .1, "pack": .2},
    "supermarket": {"goods": .5, "fresh": .2, "pack": .1, "freight": .1, "power": .1},
    "gym": {"power": .45, "parts": .25, "clean": .15, "linen": .1, "water": .05},
    "cinema": {"film": .5, "snacks": .3, "power": .2},
    "hotel": {"labor": .3, "linen": .2, "power": .15, "toiletries": .12, "clean": .1, "hfood": .13},
}

# Product-specific mixes (weights are normalised) and, where it differs from the shop type, cost of goods and shrink.
ITEM_MIX = {
    "cafe": {
        "espresso": {"beans": .6, "water": .12, "cups": .28},
        "americano": {"beans": .45, "water": .3, "cups": .25},
        "cappuccino": {"beans": .3, "milk": .4, "cups": .2, "water": .1},
        "latte": {"beans": .25, "milk": .5, "cups": .15, "sugar": .1},
        "mocha": {"beans": .2, "milk": .3, "cocoa": .25, "cups": .15, "sugar": .1},
        "coldbrew": {"beans": .5, "water": .15, "sugar": .1, "cups": .25},
    },
    "clothing": {
        "tshirt": {"fabric": .5, "trims": .12, "dye": .13, "labor": .15, "pack": .05, "freight": .05},
        "jeans": {"fabric": .45, "trims": .12, "dye": .15, "labor": .15, "pack": .05, "freight": .08},
        "dress": {"fabric": .5, "trims": .15, "dye": .1, "labor": .15, "pack": .05, "freight": .05},
        "jacket": {"leather": .35, "fabric": .2, "trims": .12, "labor": .18, "pack": .05, "freight": .1},
        "sneakers": {"leather": .2, "plastic": .25, "fabric": .15, "labor": .15, "pack": .1, "freight": .15},
        "handbag": {"leather": .45, "trims": .15, "dye": .05, "labor": .18, "pack": .07, "freight": .1},
    },
    "toys": {
        "plush": {"stuffing": .25, "fabric": .25, "labor": .2, "pack": .1, "freight": .2},
        "blocks": {"plastic": .4, "labor": .15, "pack": .2, "freight": .15, "paint": .1},
        "figure": {"plastic": .3, "paint": .2, "labor": .2, "pack": .15, "freight": .15},
        "puzzle": {"paper": .4, "labor": .15, "pack": .25, "freight": .2},
        "rccar": {"chips": .2, "battery": .2, "plastic": .2, "labor": .15, "pack": .1, "freight": .15},
        "boardgame": {"paper": .35, "plastic": .1, "labor": .15, "pack": .2, "freight": .2},
    },
    "electronics": {
        "earbuds": {"chips": .3, "battery": .2, "plastic": .2, "pack": .1, "labor": .1, "freight": .1},
        "phone": {"chips": .35, "screens": .18, "camera": .14, "memory": .11, "metal": .08, "battery": .05, "labor": .06, "pack": .03},
        "smartwatch": {"screens": .25, "chips": .3, "battery": .12, "metal": .1, "labor": .08, "pack": .05, "freight": .1},
        "tablet": {"screens": .3, "chips": .25, "memory": .12, "battery": .12, "metal": .1, "labor": .05, "pack": .03, "freight": .03},
        "laptop": {"chips": .3, "memory": .15, "screens": .15, "battery": .1, "metal": .1, "labor": .06, "pack": .04, "freight": .1},
        "tv": {"screens": .5, "chips": .15, "metal": .1, "plastic": .08, "pack": .07, "labor": .05, "freight": .05},
    },
    "supermarket": {
        "produce": {"fresh": .85, "pack": .08, "power": .04, "labor": .03},
        "dairy": {"milk": .6, "pack": .12, "power": .1, "goods": .08, "freight": .1},
        "bakery": {"flour": .45, "sugar": .1, "pastry": .15, "power": .1, "labor": .1, "pack": .1},
        "snacks": {"goods": .6, "pack": .15, "freight": .15, "sugar": .1},
        "drinks": {"goods": .6, "water": .1, "pack": .15, "freight": .15},
        "frozen": {"goods": .55, "power": .2, "pack": .1, "freight": .15},
    },
    "gym": {
        "daypass": {"power": .4, "clean": .25, "linen": .15, "parts": .15, "water": .05},
        "monthly": {"power": .4, "parts": .3, "clean": .15, "linen": .1, "water": .05},
        "yoga": {"labor": .5, "power": .2, "clean": .15, "linen": .15},
        "trainer": {"labor": .85, "power": .1, "clean": .05},
        "sauna": {"power": .55, "water": .2, "clean": .1, "linen": .15},
        "locker": {"clean": .6, "parts": .4},
    },
    "cinema": {
        "standard": {"film": .85, "power": .1, "labor": .05},
        "threed": {"film": .8, "power": .12, "parts": .05, "labor": .03},
        "vip": {"film": .75, "power": .1, "hfood": .1, "labor": .05},
        "popcorn": {"snacks": .65, "pack": .15, "power": .1, "labor": .1},
        "combo": {"snacks": .6, "pack": .2, "power": .1, "labor": .1},
        "soda": {"snacks": .55, "pack": .3, "water": .15},
    },
    "hotel": {
        "standard": {"labor": .35, "linen": .22, "power": .15, "toiletries": .13, "clean": .1, "water": .05},
        "deluxe": {"labor": .33, "linen": .22, "power": .15, "toiletries": .15, "clean": .1, "water": .05},
        "suite": {"labor": .3, "linen": .22, "power": .16, "toiletries": .18, "clean": .09, "water": .05},
        "breakfast": {"hfood": .7, "power": .1, "labor": .2},
        "spa": {"labor": .55, "toiletries": .2, "power": .15, "water": .1},
        "pickup": {"fuel": .5, "labor": .4, "parts": .1},
    },
}
# Cost of goods as a share of price where a product differs from its shop type, and shrink (spoiled or unsold stock).
ITEM_COGS = {
    ("supermarket", "produce"): 0.62, ("supermarket", "dairy"): 0.74, ("supermarket", "bakery"): 0.55,
    ("supermarket", "snacks"): 0.65, ("supermarket", "drinks"): 0.75, ("supermarket", "frozen"): 0.7,
    ("cinema", "standard"): 0.5, ("cinema", "threed"): 0.5, ("cinema", "vip"): 0.5,   # film rental is 20-55 % of tickets
    ("cinema", "popcorn"): 0.15, ("cinema", "combo"): 0.2, ("cinema", "soda"): 0.12,  # concessions run ~80-85 % margin
    ("gym", "daypass"): 0.12, ("gym", "monthly"): 0.08, ("gym", "yoga"): 0.3, ("gym", "trainer"): 0.5,
    ("gym", "sauna"): 0.2, ("gym", "locker"): 0.1,
    ("hotel", "standard"): 0.3, ("hotel", "deluxe"): 0.3, ("hotel", "suite"): 0.3,
    ("hotel", "breakfast"): 0.4, ("hotel", "spa"): 0.3, ("hotel", "pickup"): 0.4,
}
ITEM_SHRINK = {
    ("supermarket", "produce"): 0.06, ("supermarket", "dairy"): 0.03, ("supermarket", "bakery"): 0.08,
    ("supermarket", "frozen"): 0.02, ("hotel", "breakfast"): 0.05, ("cafe", "espresso"): 0.0,
}
CUISINE_COGS = {  # food cost: pizza and dosa are cheap to make, sushi and chicken dearer (NRA: median 32 %)
    "biryani": 0.30, "friedchicken": 0.33, "pizza": 0.27, "burger": 0.31, "noodles": 0.28, "dosa": 0.26, "sushi": 0.38,
}
CUISINE_MIX = {
    "biryani": {"rice": .3, "mutton": .2, "chicken": .2, "spices": .15, "oil": .05, "pack": .1},
    "friedchicken": {"chicken": .5, "oil": .2, "flour": .1, "spices": .05, "pack": .15},
    "pizza": {"flour": .3, "cheese": .3, "veg": .15, "oil": .05, "pack": .2},
    "burger": {"beef": .35, "flour": .2, "veg": .1, "cheese": .1, "oil": .05, "pack": .2},
    "noodles": {"noodles": .3, "veg": .2, "chicken": .15, "oil": .1, "spices": .1, "pack": .15},
    "dosa": {"lentils": .35, "rice": .2, "veg": .15, "oil": .1, "spices": .05, "pack": .15},
    "sushi": {"fish": .4, "rice": .2, "veg": .1, "spices": .05, "pack": .25},
}
CUISINE_ITEM_MIX = {
    "chickenbiryani": {"rice": .3, "chicken": .3, "spices": .12, "oil": .08, "veg": .08, "pack": .12},
    "muttonbiryani": {"rice": .28, "mutton": .38, "spices": .12, "oil": .08, "pack": .14},
    "vegbiryani": {"rice": .38, "veg": .28, "spices": .12, "oil": .1, "pack": .12},
    "raita": {"milk": .55, "veg": .15, "spices": .1, "pack": .2},
    "kebab": {"mutton": .45, "spices": .15, "oil": .1, "pack": .15, "power": .15},
    "gulabjamun": {"milk": .35, "sugar": .3, "flour": .1, "oil": .1, "pack": .15},
    "wings": {"chicken": .5, "flour": .1, "oil": .2, "spices": .06, "pack": .14},
    "bucket": {"chicken": .55, "flour": .1, "oil": .17, "spices": .06, "pack": .12},
    "chickburger": {"chicken": .35, "flour": .2, "oil": .12, "veg": .1, "pack": .15, "cheese": .08},
    "fries": {"veg": .4, "oil": .25, "pack": .2, "spices": .05, "power": .1},
    "tenders": {"chicken": .55, "flour": .12, "oil": .15, "spices": .08, "pack": .1},
    "cola": {"snacks": .6, "cups": .2, "pack": .1, "water": .1},
    "margherita": {"flour": .3, "cheese": .3, "veg": .15, "oil": .05, "pack": .15, "power": .05},
    "pepperoni": {"flour": .25, "cheese": .28, "beef": .2, "oil": .04, "pack": .15, "power": .08},
    "veggie": {"flour": .28, "cheese": .25, "veg": .27, "oil": .05, "pack": .15},
    "garlicbread": {"flour": .45, "oil": .15, "cheese": .1, "spices": .08, "pack": .15, "power": .07},
    "pasta": {"flour": .35, "cheese": .2, "veg": .15, "oil": .1, "pack": .12, "spices": .08},
    "tiramisu": {"cheese": .3, "milk": .2, "sugar": .15, "cocoa": .15, "pack": .1, "flour": .1},
    "classic": {"beef": .38, "flour": .2, "veg": .12, "cheese": .06, "oil": .04, "pack": .2},
    "cheese": {"beef": .35, "flour": .18, "cheese": .15, "veg": .1, "pack": .2, "oil": .02},
    "double": {"beef": .5, "flour": .15, "cheese": .12, "veg": .06, "pack": .17},
    "burgerfries": {"veg": .4, "oil": .25, "pack": .2, "spices": .05, "power": .1},
    "shake": {"milk": .45, "sugar": .2, "cups": .15, "cocoa": .1, "pack": .1},
    "rings": {"veg": .3, "flour": .25, "oil": .25, "pack": .15, "spices": .05},
    "chowmein": {"noodles": .3, "veg": .22, "chicken": .12, "oil": .1, "spices": .1, "pack": .16},
    "ramen": {"noodles": .28, "chicken": .22, "veg": .1, "oil": .08, "spices": .12, "pack": .2},
    "friedrice": {"rice": .35, "veg": .2, "chicken": .12, "oil": .1, "spices": .08, "pack": .15},
    "dumplings": {"flour": .3, "veg": .2, "chicken": .2, "oil": .08, "pack": .16, "spices": .06},
    "springrolls": {"flour": .25, "veg": .3, "oil": .22, "pack": .15, "spices": .08},
    "manchurian": {"veg": .3, "flour": .12, "chicken": .2, "oil": .12, "spices": .1, "pack": .16},
    "masaladosa": {"lentils": .35, "rice": .2, "veg": .2, "oil": .1, "spices": .05, "pack": .1},
    "idli": {"lentils": .4, "rice": .3, "veg": .05, "oil": .05, "spices": .05, "pack": .15},
    "vada": {"lentils": .5, "oil": .2, "spices": .08, "veg": .05, "pack": .17},
    "filtercoffee": {"beans": .3, "milk": .4, "sugar": .1, "cups": .15, "water": .05},
    "thali": {"rice": .22, "lentils": .18, "veg": .25, "milk": .1, "oil": .08, "spices": .07, "pack": .1},
    "uttapam": {"lentils": .38, "rice": .2, "veg": .2, "oil": .1, "pack": .12},
    "salmonroll": {"fish": .45, "rice": .2, "veg": .05, "pack": .2, "spices": .05, "oil": .05},
    "nigiri": {"fish": .55, "rice": .18, "pack": .17, "spices": .05, "veg": .05},
    "miso": {"lentils": .2, "veg": .2, "fish": .2, "pack": .2, "spices": .1, "water": .1},
    "tempura": {"fish": .3, "flour": .2, "oil": .25, "veg": .1, "pack": .15},
    "bento": {"fish": .3, "rice": .2, "chicken": .1, "veg": .12, "pack": .2, "spices": .08},
    "matcha": {"milk": .4, "sugar": .2, "cups": .2, "pack": .1, "spices": .1},
}
CUISINE_ITEM_COGS = {"cola": 0.2, "filtercoffee": 0.22, "shake": 0.25, "raita": 0.3, "matcha": 0.3}


def ingredients_json():
    return [dict(id=i, name=n, unit=u, base=b, volatility=v, shock=sh, passThrough=pt) for i, n, u, b, v, sh, pt in INGREDIENTS]


def with_manager(staff):
    """Every shop can hire one Manager, who sets its prices automatically (src/core/manager.ts).
    Priced from the shop's first role: hiring 1.5x, wage 0.6x, training 1.5x. He adds a share of the shop's profit, so he
    pays off in busy or big shops, not in a tiny one. A shop that already has one (the hotel) keeps it."""
    if any(r[0] == "manager" for r in staff):
        return staff
    _, _, hire, salary, _, upgrade = staff[0]
    rnd = lambda v, step: int(round(v / step) * step)
    return staff + [("manager", "Manager", rnd(hire * 1.5, 100), rnd(salary * 0.6, 50), 1, rnd(upgrade * 1.5, 100))]


def shops_json():
    out = {}
    for cat, s in SHOPS.items():
        out[cat] = {
            "items": [dict(id=i, name=n, price=p, unlockCost=u,
                           **({"mix": norm(ITEM_MIX[cat][i])} if i in ITEM_MIX.get(cat, {}) else {}),
                           **({"cogs": ITEM_COGS[(cat, i)]} if (cat, i) in ITEM_COGS else {}),
                           **({"shrink": ITEM_SHRINK[(cat, i)]} if ITEM_SHRINK.get((cat, i)) else {}))
                      for i, n, p, u in s["items"]],
            "mix": norm(MIX[cat]),
            "upgrades": [dict(id=i, name=n, stat=st, base=b, step=sp, mode=m, digits=d, unit=un, baseCost=c, maxLevel=ml)
                         for i, n, st, b, sp, m, d, un, c, ml in s["upgrades"]],
            "staff": [dict(id=i, name=n, hireCost=h, salary=sl, maxCount=mc, upgradeCost=uc) for i, n, h, sl, mc, uc in with_manager(s["staff"])],
            "capacityUpgrade": CAPACITY[cat],
        }
    return out


# How strongly demand falls as prices rise (customers lost per 1 % price rise): necessities are less elastic.
ELASTICITY = {"clothing": 1.5, "toys": 1.4, "cafe": 1.3, "electronics": 1.8, "restaurant": 1.2,
              "supermarket": 1.1, "gym": 1.2, "cinema": 1.3, "hotel": 1.2}


def categories_json():
    keys = ["id", "name", "minSize", "model", "avgTicket", "conversion", "cogs", "visitSeconds", "color", "buildCost"]
    out = [dict(zip(keys, row)) for row in CATEGORIES]
    for c in out:
        c["elasticity"] = ELASTICITY[c["id"]]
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
    return [dict(id=i, name=n, color=c, ticketMult=t, appeal=a, mix=norm(CUISINE_MIX[i]), cogs=CUISINE_COGS[i],
                 items=[dict(id=ii, name=nn, price=pp, unlockCost=uu, mix=norm(CUISINE_ITEM_MIX[ii]),
                            **({"cogs": CUISINE_ITEM_COGS[ii]} if ii in CUISINE_ITEM_COGS else {}))
                       for ii, nn, pp, uu in items])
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


# ---- more shop types (tools/mall_shops.py)
import mall_shops as more  # noqa: E402

CATEGORIES.extend(more.CATEGORIES)
INGREDIENTS.extend(more.INGREDIENTS)
ELASTICITY.update(more.ELASTICITY)
CAPACITY.update(more.CAPACITY)
for _id, _spec in more.SHOPS.items():
    SHOPS[_id] = {k: v for k, v in _spec.items() if k != "mix"}
    MIX[_id] = _spec["mix"]
FOOD.extend(more.FOOD)


def write(name, data):
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    print("wrote", name)


if __name__ == "__main__":
    write("categories.json", categories_json())
    write("shops.json", shops_json())
    write("cuisines.json", cuisines_json())
    write("ingredients.json", ingredients_json())
    write("floor1.json", F1)
    write("floor2.json", F2)
    write("floor3.json", F3)
