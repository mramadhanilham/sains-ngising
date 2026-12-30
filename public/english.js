// Match the six original articles by slug. Preserve their references and routes.
const englishArticles={
kopi:['Biology','Why does coffee make me need to poop?',
'One sip and your gut calls an urgent meeting. Can coffee really reach the end of your intestine that fast?',
'What actually moves?',
'Imagine a queue at a ticket window. When it opens, people at the front can move while the newest arrival is still at the back. Similarly, contractions in the colon can move material already there when you start drinking coffee.',
'Four interesting minutes',
'In 1990 Brown and colleagues asked 99 young adults about coffee. Of these, 29% said it made them feel the urge to have a bowel movement. The team then measured pressure in the lower colon of 14 participants.',
'In the eight who reported this effect, activity increased within four minutes of drinking regular or decaffeinated coffee. Hot water did not produce the same response. The other six did not show this increase.',
'Caffeine alone cannot explain the result. This was a small study, and responses vary. Both you and your friend who can sit over coffee for hours may have perfectly plausible stories.','Find a toilet'],
metana:['Environment','How much methane comes from septic tanks in Pontianak?',
'How much gas might escape each day from a home with four residents? First we need to know what was measured, where and who used the tank.',
'From four people to a whole city',
'In Hanoi, Huynh and colleagues measured emissions from the first chamber of ten tanks receiving toilet waste. Their average was 11.92 grams of methane per user per day. Applying that rate to four users gives an estimated 47.68 grams of CH₄ per day from the first chamber.',
'Why is a citywide estimate difficult?',
'Population figures do not tell us how many people use comparable tanks. Some share tanks or use other systems. Sludge retention and organic matter can affect emissions. A city estimate needs user counts by system and locally representative measurements.',
'On page 46 of a UNICEF sanitation compendium, a scenario for 12,000 Pontianak households lists 3,360 kg CO₂e per day from septic tank methane. CO₂e expresses warming in carbon dioxide equivalents. It does not measure the mass of methane.',
'Gas production, gas release and potential recovery are different quantities. Our simulation estimates first-chamber emissions using the Hanoi study. Change the number of users and see how the estimate moves.','Try the simulation'],
percikan:['Physics','Why does toilet water splash back up?',
'You are sitting quietly when a droplet shoots up. Fluid physics offers a possible explanation with a striking name, the Worthington jet.',
'A momentary cavity',
'Picture a ball falling into a pool. Water moves aside as the ball enters and can leave an air cavity behind. The surrounding water pressure pushes the walls back towards the centre.',
'Inwards, then upwards',
'As flows converge, some water can shoot upwards in a thin column. Its tip may break into droplets. This is how a downward movement can trigger an upward jet.',
'A splash may also appear at first impact. The initial ring of water spreading outwards and the later jet after the cavity closes are separate events.',
'Ball experiments illustrate the mechanism. Varying shapes, speeds and water depths mean seat height alone cannot predict the splash in your bathroom.','More articles'],
'batu-layang':['Environment','Where does the waste go after a septic tank is emptied?',
'There is a journey in Pontianak we rarely think about. It starts at a household tank and may end in Batu Layang.',
'What does the truck carry?',
'Some solids settle and accumulate with liquid in the tank. The mixture pumped out is called faecal sludge. Taking it away is only the first step.',
'Meet the treatment plant',
'An IPLT is a faecal sludge treatment plant. A 2023 Universitas Tanjungpura study discusses Batu Layang on Jalan Kebangkitan Nasional in North Pontianak. The neighbouring landfill handles a different waste stream.',
'The researchers also described obstacles to scheduled emptying at the time of the study. The existence of the plant alone cannot tell us how much sludge actually gets there.',
'To trace a truck we would want plant reception records. How much arrived, when did the truck come and where was its load collected? Those records could tell the next chapter.','Explore data and research'],
mengapung:['Biology','Why does some poop float and some sink?',
'Two things can have the same mass but occupy different volumes. The same is true in the toilet.',
'Small bubbles, big effect',
'Density is mass divided by volume. Trapped gas adds volume with little additional mass. If average density drops below that of the surrounding water, stool floats.',
'What happens when the gas is compressed?',
'In a 1972 study researchers examined samples from 33 healthy people and six patients with fat malabsorption. When pressure rose and the volume of gas fell, all previously floating samples sank.',
'Once gas was removed, originally floating and sinking samples had similar specific gravity. Gas content made a big difference in this study.',
'A single look in the bowl cannot establish fat content or diagnose a health condition. It can give us a lesson in buoyancy.','More articles'],
waktu:['Everyday life','How much of your life goes down the toilet?',
'Fifteen minutes feels short. Repeat it daily over decades and it might add up to that long holiday you dream of.',
'Start with one visit',
'Say you spend 15 minutes on the toilet once a day. Across a 365-day year that adds up to 5,475 minutes, or 91 hours and 15 minutes.',
'Keep that routine for 60 years?',
'Multiply 5,475 by 60 and divide by 1,440 minutes in a day. That is about 228 full days, including the time you spend reading, daydreaming or picking your next video.',
'This calculation ignores leap years and assumes a constant routine. At five minutes per day the figure drops to about 76 days.',
'Try recording the length of a few visits, average them and enter it in the calculator. Change one input to compare two scenarios.','Calculate my time']
};
for(const a of articles){
 const [category,title,...texts]=englishArticles[a[2]];
 a[0]=category;a[1]=title;a[a.length-1]=texts.pop();
 a.splice(3,a.length-6,...texts);
}
articles[1][articles[1].length-3][0][0]='Huynh et al. (2021) · Environmental Science & Technology';
articles[1][articles[1].length-3][1][0]='UNICEF sanitation compendium · p. 46';
articles[2][articles[2].length-3][0][0]='Eric Fauble · Water entry experiment';
articles[5][articles[5].length-3][0][0]='Calculation and calculator';
window.errorsEN={
'Nama akun atau kata sandi salah.':'Incorrect username or password.',
'Nama akun telah digunakan.':'Username already taken.',
'Kode pendaftaran salah.':'Invalid invitation code.',
'Nama akun harus terdiri atas 3–32 huruf, angka, titik, tanda hubung, atau garis bawah.':'Use 3–32 letters, digits, dots, hyphens or underscores.',
'Gunakan 12–128 karakter untuk kata sandi.':'Use 12–128 characters for your password.',
'Terlalu banyak percobaan. Coba lagi nanti.':'Too many attempts. Try again later.',
'Kunci admin salah.':'Invalid admin key.',
'Periksa jumlah dan email.':'Check the toilet count and email address.',
'Setujui lokasi terlebih dahulu.':'Publish the site first.',
'Lokasi tersebut sudah tercatat.':'This place is already listed.',
'Hanya lokasi milikmu yang belum memiliki ulasan dan foto yang bisa dihapus.':'You can only remove your own sites with no photos or reviews.',
'Data berubah. Muat ulang.':'The data has changed. Please reload.',
'Masuk kembali untuk mengirim kontribusi.':'Sign in again to post.',
'Coba lagi nanti.':'Try again later.',
'Maksimal 8 foto per akun di tempat ini.':'Up to eight photos per account at this site.',
'Batas 40 foto per hari tercapai.':'Daily limit of 40 photos reached.',
'Batas 30 lokasi per hari tercapai.':'Daily limit of 30 sites reached.'
};
