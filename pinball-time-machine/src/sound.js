// Extra sound cases for the engine's synth (inserted into its switch).
case "steam": this.noise(.42, .3, 5200, .6), this.noise(.3, .16, 2300, .9, .05), this.tone("sine", 1900 * a, 1500, .3, .03); break;
case "clang": this.tone("triangle", 1244 * a, 1220 * a, .5, .13), this.tone("sine", 2790 * a, 2760 * a, .32, .07), this.tone("sine", 3710 * a, 3690 * a, .18, .04), this.noise(.02, .16, 4600, 4); break;
case "gears": for (let l = 0; l < 7; l++) this.noise(.03, .22, 2600 + l % 2 * 900, 6, l * .065), this.tone("square", 300 + l % 2 * 90, 180, .03, .05, l * .065); this.tone("triangle", 196, 392, .45, .12, .42); break;
case "warp": this.tone("sawtooth", 70, 900, 1.1, .1), this.tone("sine", 1400, 120, 1.2, .14, .1), this.tone("sine", 1407, 126, 1.2, .12, .12), this.noise(1.3, .16, 900, .5), this.tone("sine", 45, 28, 1.3, .3, .2); break;
case "gunshot": this.noise(.16, .5, 1500, .5), this.noise(.4, .2, 420, .7, .02, "lowpass"), this.tone("square", 210, 50, .1, .2), this.tone("triangle", 2100 * a, 700, .3, .05, .09); break;
case "glass": for (let l = 0; l < 6; l++) this.tone("triangle", (2300 + Math.random() * 2600), 0, .1 + Math.random() * .14, .09, l * .028); this.noise(.14, .24, 6800, 2); break;
