import { latLonToCartesian } from "../lib/geo";

console.log("North Pole:", latLonToCartesian(90, 0));

console.log("South Pole:", latLonToCartesian(-90, 0));

console.log("Equator:", latLonToCartesian(0, 0));

console.log("90° East:", latLonToCartesian(0, 90));

console.log(
    "Aircraft:",
    latLonToCartesian(28.5, 81, 10000)
);