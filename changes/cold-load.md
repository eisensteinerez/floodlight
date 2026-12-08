PR: 121
The first visit no longer opens on a blank screen. The Floodlight logo, a skeleton header and skeleton cards appear right away (about 0.2 s on a slow phone connection, down from 2.5 s), and the app replaces them once it is ready. If that takes longer than 12 seconds, the screen says so and offers Try again.
The Lab, Prop Explorer, the Lab tools and boards now load the first time you open them, or quietly once the first screen is up. That takes 58 KB (gzip) off the first load: 842 KB down to 784 KB.
