// The words the reader knows. Everything in lower case.

const list = (text) => new Set(text.trim().split(/\s+/));

export const TITLES = new Map(Object.entries({
  kak: "kak", ka: "kak", kakak: "kak", bang: "bang", bg: "bang", abang: "bang", mas: "mas", mbak: "mbak", mba: "mbak", pak: "pak", bapak: "pak",
  bu: "bu", ibu: "bu", om: "om", tante: "tante", koh: "koh", ko: "koh", ci: "ci", cici: "ci", bro: "bro", sis: "sis", teh: "teh",
  kang: "kang", dek: "dek", dik: "dek", uda: "uda", uni: "uni", mang: "mang", si: "",
}));

// "teh", "kang", "ko" and "ci" are also other words, so they are titles only before a name.
export const COMMON_NAMES = list(`
  abdul ade adi adit aditya adinda agnes agung agus ahmad aisyah aji akbar alan aldi aldo alex alfi alif alya amel amelia ami amin amir ana anang
  andi andika andra andre andreas andri andy anggi anggun angga ani anisa anita anna anton anwar ardi arga ari arief arif arifin aris arman arya asep
  asih astri astuti atik ayu bagas bagus bambang bayu bela bella beni benny bima boby bobi bowo budi budiman cahya cahyo candra chandra cindy
  citra danang dani daniel danu darma david deni denny desi desy devi dewa dewi dian dika dimas dina dini dinda dito dodi doni donny dwi edi edo edwin
  eka eko elisa ella elsa emma endah endang eni erik erna erni evi fadil fadli fahmi fahri faisal fajar farah farhan fatimah febri feri ferry
  fika fina firman fitri fitria galang galih gilang gina gita guntur hadi hafiz hana hani hanif haris hendra hendri heni herman heru hesti
  ika ilham imam iman indah indra intan irfan irma irwan ita iwan jaka jamal jihad joko jono joni juli julia kartika kevin kiki krisna lala laras lia
  lili lilis lina linda lisa lukman luki luthfi made maman marni maya mega melati meli mila mira mita mona nabila nadia nanda nanang nia nina nisa nita
  nova novi nur nurul okta oki pandu panji pras prasetyo putra putri putu rafi rahma rahmat raka rama ramdan randi rani ratih ratna reza rian riana ridho
  ridwan rika riki rina rini rio risa riska riski rita rizal rizka rizki rizky robi roni ronny rosa rudi ryan salma salsa samsul santi santo sari sarah
  satria septi shinta silvi sinta siska siti slamet soni sri sugeng sulis surya susan susi susanti syifa tari taufik tejo teguh tia tika tina tini tito tiwi
  tomi tommy toni tono tri udin ujang ulfa umar umi vera vina vino wahyu wati wawan widi widya wira wisnu wulan yanti yanto yoga yogi yudi yulia yuli yuni yusuf
  zahra zaki zainal nyoman ketut wayan gede ucok togar hendro bimo damar aryo tasya vania clara felix kenny michael john
`);

// Things people pay for, and headings. Never taken for a person.
export const ITEM_WORDS = list(`
  ayam bebek sapi daging ikan ikannya udang cumi kambing sosis bakso jagung sate nasi mie mi indomie sayur sayuran bumbu saus saos sambal kecap mentega minyak garam gula
  arang briket gas kompor panggangan tusuk plastik piring gelas sendok tisu tissue es batu air minum minuman makan makanan snack cemilan camilan jajan jajanan
  kopi teh susu jus soda cola sirup boba buah semangka melon mangga jeruk pisang roti kue tart donat martabak gorengan risol pizza burger steak
  villa vila hotel penginapan homestay kamar kos sewa tenda alat tikar sound speaker lampu listrik bensin bbm solar tol parkir tiket masuk kapal kereta bus bis mobil
  motor travel grab gojek gocar ojol taksi ongkir ongkos transport kado hadiah bunga dekor balon kembang api petasan terompet sarapan siang malam pagi sore lunch dinner
  belanja belanjaan bahan indomaret alfamart alfa superindo pasar warung resto restoran cafe kafe tip tips pajak admin asuransi lapangan futsal badminton bola kaos seragam
  print fotokopi obat galon beras telur telor tahu tempe kerupuk keripik lontong ketupat rendang soto rawon pecel seafood kepiting kerang bbq grill lainnya dll
  karaoke bioskop nonton wifi pulsa internet laundry bakar bakaran lauk lalapan salad keju coklat cokelat permen rokok popcorn ramen sushi cilok seblak dimsum sayurnya
  pop mieayam marshmallow frozen food nugget kentang ubi singkong kacang wedang jahe bandrek spanduk konsumsi akomodasi transportasi
`);

// Words that are neither a person nor a thing.
export const STOP_WORDS = list(`
  pengeluaran biaya keperluan kebutuhan pembayaran kegiatan keterangan tempat lokasi waktu agenda bagian orangnya transaksi dibayar talangan
  yang yg ikut peserta anggota catatan rincian detail daftar total jumlah jumlahnya patungan split bill nota list ini itu tadi kemarin kmrn terus trus oke ok jadi eh guys gaes ya
  yaa btw kalo kalau udah sudah udh dah sdh juga jg lagi lg aja doang saja dong kok nih deh sih sip siap mantap makasih thanks thx tolong semua semuanya masing halo hai pagi siang
  dan sama buat untuk utk dari dgn dengan ke di pas lunas nanti ntar besok hari tanggal tgl jam info note ps nb belum blm bayar beli rp per orang kita kami dia mereka kamu lu lo
  gimana berapa siapa mana apa kapan dulu nitip baru cuma tapi karena soalnya update rekap hasil tahun natal acara liburan jalan bareng nya wkwk haha hehe lah kan
  uang duit kas sekitar kira kira2 kayaknya harga seharga habis abis kena bukan tidak ga gak nggak nomor no rek rekening wa minus kurang lebih plus x tanpa kecuali selain
`);

export const ME = list("aku saya gue gw gua ane w sy ak akuu");
export const FILLERS = list(`
  udah sudah udh dah sdh tadi td ya yaa yah dong kok aja saja doang nih deh sih juga jg dulu dl rp seharga harga habis abis kena cuma cm sekalian yang yg lagi lg terus trus oke ok
  jadi eh guys gaes btw kalo kalau kemarin kmrn uang duit sekitaran tuh semua semuanya total totalnya si itu ini halo hai baru
`);
export const VERBS = list(`
  beli beliin belikan membeli bayar byr bayarin bayari bayarkan membayar mbayar talangin talangi nalangin nalangi menalangi keluar keluarin ngeluarin cover nutup nutupin tutup
  tutupin pesen pesan pesenin mesen memesan order booking sewa nyewa patungan tf transfer trf trsfr trnsfr bawa modalin traktir modal nombok nombokin checkout
`);
export const NOT = "(?:ga|gak|nggak|ngga|enggak|engga|g|gk|tidak|tdk|ndak|kagak|kaga|tak|blm|belum|belom)";
export const JOINERS = list("dan sama sm ama & + n dgn dengan plus serta");
export const COUNT_WORDS = new Map(Object.entries({
  berdua: 2, bertiga: 3, berempat: 4, berlima: 5, berenam: 6, bertujuh: 7, berdelapan: 8, bersembilan: 9, bersepuluh: 10,
}));
