PORTFOLIO SERVER (Railway + Neon)
=================================
Is folder mein 4 cheezein hain:
  index.html    aapki website
  server.js     chhota server (database se baat karta hai)
  package.json  Railway ko batata hai kya install karna hai
  .gitignore    GitHub ko batata hai kya upload nahi karna

Kaam kaise karta hai:
  Visitor site kholta hai -> server Neon database se aapka content uthata hai.
  Admin mein "Publish" dabate hi content Neon mein save ho jaata hai, hamesha ke liye.
  Views bhi Neon mein count hote hain. Redeploy ya restart par kuch nahi udta.

------------------------------------------------------------
STEP 1: NEON (database)
------------------------------------------------------------
1. neon.tech par signup karo (free plan chalega).
2. New Project banao (naam kuch bhi, region apne paas ka, jaise Singapore).
3. Dashboard par "Connect" / "Connection string" dikhega.
   Wahan se poori string copy karo. Aisi dikhti hai:
   postgresql://user:password@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require
4. Isko kisi ko bhejna mat. Ye sirf Railway ke Variables mein daalni hai (Step 3).
Tables apne aap ban jaayengi, aapko kuch nahi karna.

------------------------------------------------------------
STEP 2: GITHUB (code rakhne ke liye)
------------------------------------------------------------
1. github.com par login karo, "New repository" banao (naam: portfolio-site).
   Private rakhna chahein to rakh sakte ho. Railway private repo bhi padh leta hai.
2. "uploading an existing file" par click karo.
3. Is folder ki 4 files drag karo: index.html, server.js, package.json, .gitignore
   (folder ke andar ki files, folder nahi).
4. "Commit changes" dabao.

------------------------------------------------------------
STEP 3: RAILWAY (hosting)
------------------------------------------------------------
1. railway.com par "Login with GitHub" karo.
2. New Project -> Deploy from GitHub repo -> apna portfolio-site repo chuno.
3. Project khulne ke baad service par click karo -> "Variables" tab.
   Ye 4 variables add karo:

   DATABASE_URL     = (Neon wali poori string)
   ADMIN_EMAIL      = aapka admin email
   ADMIN_PASSWORD   = naya, lamba, strong password
   SESSION_SECRET   = koi bhi 40+ random akshar (jaise keyboard par ulta seedha type kar do)

   Chaat mein share kiya hua purana password use mat karna. Naya rakho.
4. "Settings" -> "Networking" -> "Generate Domain" dabao.
   Aapko xxxx.up.railway.app jaisa link mil jaayega.
5. Deploy khatam hone do (1-2 minute). "Deployments" tab mein logs dekh sakte ho.
   Logs mein "Portfolio running on port ..." dikhna chahiye.

------------------------------------------------------------
STEP 4: ADMIN
------------------------------------------------------------
1. Apni site kholo, URL ke end mein #admin lagao  (ya logo par 5 baar tap karo).
2. ADMIN_EMAIL aur ADMIN_PASSWORD se login karo.
3. Sab edit karo, phir "Publish" dabao. Page reload hoga aur content hamesha ke liye save.
4. Views tab mein total views, visitors, aaj ke aur 7 din ka chart dikhega.
   Aap login hone ke baad ke apne visits count nahi hote.

------------------------------------------------------------
PASSWORD / EMAIL BADALNA
------------------------------------------------------------
Railway -> Variables mein ADMIN_PASSWORD (ya ADMIN_EMAIL) badlo. Railway khud redeploy kar dega.

------------------------------------------------------------
DHYAN DENE WALI BAATEIN
------------------------------------------------------------
* Admin se jo images upload karte ho wo database ke andar jaati hain.
  Chhoti rakho (har image apne aap resize hoti hai). Total 12 MB se zyada save nahi hoga.
* Neon free plan kuch der inactive rehne par database ko sula deta hai.
  Uske baad pehla visit 1-2 second slow ho sakta hai. Phir normal.
* Railway free nahi hai: trial credit ke baad paid plan lagta hai.
  Taaza pricing railway.com/pricing par dekh lena.
* 5 galat login ke baad 15 minute ke liye login band ho jaata hai.
* Agar site khulne par default content (Kai Mercer) dikhe: ya to abhi tak admin se
  kuch save nahi kiya, ya DATABASE_URL galat hai. Railway Logs mein "database:" wali line dekho.
