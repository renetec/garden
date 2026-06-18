const res = await fetch("https://api.github.com/zen");
console.log(await res.text());
