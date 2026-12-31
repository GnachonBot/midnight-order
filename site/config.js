/* Midnight Order roleplay configuration. Safe to publish; NEVER add Discord secrets here.
 * Change quantities/prices here for new forms. Cash, stock and reports live in Cloudflare D1.
 * Unknown prices default to $0. Weed and Coke output quantities are entered at reporting time. No real banking API is used.
 */
window.MIDNIGHT_CONFIG = {
  workerUrl: "https://icy-rose-receipts.gamingnacho1-0d4.workers.dev",
  currency: "$",
  mollyBuyPrice: 100, // When a member BUYS Molly, $100 per pill is credited to the group when paid
  // Tink's Medical Bay • GTA RP stock, not real-life medicine ordering.
  // RP Medical Bay unit prices; future receipts only (past receipts keep original values).
  // Preserve the user's RP item spelling "Ephedriane".
  medicalSupplies: [
    {sku:"med:bandages",name:"Bandages",cost:10},
    {sku:"med:oxy",name:"Oxy",cost:80},
    {sku:"med:morphine",name:"Morphine",cost:100},
    {sku:"med:xanax",name:"Xanax",cost:60},
    {sku:"med:ephedriane",name:"Ephedriane",cost:40},
    {sku:"med:promethazine",name:"Promethazine",cost:40},
    {sku:"med:medical_kit",name:"Medical Kits",cost:0},
    {sku:"med:trauma_kit",name:"Trauma Kits",cost:0}
  ],
  // Separate Family Shop gear stock. This is not the Armoury loan ledger.
  shopEquipment: [
    {sku:"gear:armour_plate",name:"Armour Plates",price:900},
    {sku:"gear:armour_repair_kit",name:"Armour Repair Kits",price:900}
  ],
  // Greenhouse: distinct finished-joint stock. Rolling one joint uses one
  // Rolling Paper; Water and Plant Nutrition keep the existing Weed recipe stock.
  greenhouseJoints: [
    {sku:"joint:og_kush",name:"OG Kush Joints"},
    {sku:"joint:gelato",name:"Gelato Joints"},
    {sku:"joint:shake",name:"Shake Joints"},
    {sku:"joint:ak47",name:"AK47 Joint"},
    {sku:"joint:purple_haze",name:"Purple Haze Joint"}
  ],
  greenhouseSupplies: [
    {sku:"ing:rolling_paper",name:"Rolling Paper",cost:5}
  ],
  recipes: {
    meth: {
      title:"Meth", description:"5 ingredients • 12 bags per batch", yield:12, wage:300,
      ingredients:[
        {sku:"ing:preservative",name:"Preservative",qty:3,cost:40},
        {sku:"ing:bulk_gelatin",name:"Bulk Gelatin",qty:3,cost:36},
        {sku:"ing:caffeine_pills",name:"Caffeine Pills",qty:5,cost:20},
        {sku:"ing:baggie",name:"Baggie",qty:1,cost:30},
        {sku:"ing:vacuum_seal",name:"Vacuum Seal",qty:1,cost:30}
      ]
    },
    weed: {
      title:"Weed", description:"Water + plant nutrition • yield and sell price still to be confirmed", yield:null,wage:0,
      ingredients:[
        {sku:"ing:water",name:"Water",qty:5,cost:10},
        {sku:"ing:plant_nutrition",name:"Plant Nutrition",qty:5,cost:25}
      ]
    },
    coke: {
      // Powdered Milk is a separate ingredient. Coke Run adds collected bricks to
      // shared chest stock; each brick means 9–12 estimated Coke bags.
      title:"Coke Run", description:"Bring Coke bricks back to the chest (9–12 estimated bags each) • $500 per run • Powdered Milk separate in stock",yield:null,wage:500,
      ingredients:[
        {sku:"ing:powdered_milk",name:"Powdered Milk",qty:1,cost:15},
        {sku:"ing:brick",name:"Coke Brick (in chest)",qty:1,cost:0}
      ]
    },
    molly: {
      title:"Molly", description:"Meth Bag + Pill Bottle + 1 Coke Bag • 10 pills per batch", yield:10,wage:100,
      ingredients:[
        {sku:"product:meth",name:"Meth Bag",qty:1,cost:0}, // Unknown transfer value defaults to $0
        {sku:"ing:pill_bottle",name:"Pill Bottle",qty:1,cost:8},
        {sku:"product:coke",name:"Coke Bag (1 = 10 Molly)",qty:1,cost:0}
      ]
    }
  }
};
