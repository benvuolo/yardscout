/* Which body panels change at a facelift: the numbers of /fits/facelift. Made by
 * scraper/oem_fitment/facelift_study.py (its docstring says how they are counted);
 * don't edit by hand. parts: [name, facelifts with a new number only, with the old
 * and a new one, facelifts compared]; cars: [make, model, first year of the
 * facelift, body years, panels with a new number, with both, with the same]. */
export const FACELIFTS = {"asOf": "2026-12-24", "facelifts": 323, "makes": 30, "years": [1993, 2022], "parts": [["Rear door", 8, 13, 204], ["Front door", 8, 17, 233], ["Liftgate", 11, 6, 83], ["Front fender", 30, 12, 201], ["Hood", 41, 19, 235], ["Trunk lid", 22, 11, 94], ["Rear bumper", 58, 28, 188], ["Front bumper", 80, 26, 147], ["Grille", 66, 21, 108]], "cars": [
    ["Nissan", "Altima", 2010, [2007, 2012], ["Hood", "Front bumper"], [], ["Rear door", "Front door", "Front fender", "Trunk lid", "Rear bumper"]],
    ["Ford", "Focus", 2015, [2012, 2018], ["Trunk lid", "Rear bumper", "Grille"], ["Hood", "Front bumper"], ["Rear door", "Front door", "Front fender"]],
    ["Honda", "Accord", 2006, [2003, 2007], ["Trunk lid", "Rear bumper", "Front bumper"], [], ["Rear door", "Front door", "Front fender", "Hood"]],
    ["Chevrolet", "Equinox", 2016, [2010, 2017], ["Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Liftgate", "Front fender", "Hood"]],
    ["Ford", "Fusion", 2010, [2006, 2012], ["Front fender", "Hood", "Rear bumper", "Front bumper", "Grille"], ["Trunk lid"], ["Rear door", "Front door"]],
    ["Honda", "Civic", 2009, [2006, 2011], ["Front bumper"], [], ["Rear door", "Front door", "Hood", "Trunk lid", "Rear bumper"]],
    ["Toyota", "Camry", 2005, [2002, 2006], ["Front bumper", "Grille"], [], ["Rear door", "Front door", "Front fender", "Hood", "Rear bumper"]],
    ["Ford", "Escape", 2017, [2013, 2019], ["Liftgate", "Hood", "Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Front fender"]],
    ["Chevrolet", "Silverado 1500", 2003, [1999, 2006], ["Front fender", "Hood", "Grille"], [], ["Rear door", "Front door", "Rear bumper"]],
    ["Nissan", "Sentra", 2016, [2013, 2019], ["Front fender", "Hood", "Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Trunk lid"]],
    ["GMC", "Acadia", 2013, [2007, 2016], ["Front fender", "Hood", "Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Liftgate"]],
    ["Hyundai", "Elantra", 2014, [2011, 2016], ["Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Front fender", "Hood", "Trunk lid"]],
    ["Kia", "Optima", 2014, [2011, 2015], ["Trunk lid", "Rear bumper", "Front bumper", "Grille"], [], ["Rear door", "Front door", "Front fender", "Hood"]],
    ["Toyota", "Corolla", 2005, [2003, 2008], ["Front bumper", "Grille"], [], ["Rear door", "Front door", "Front fender", "Hood", "Trunk lid", "Rear bumper"]],
]};
