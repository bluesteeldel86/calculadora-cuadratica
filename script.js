let chart;

function calcular(){

    let a = parseFloat(document.getElementById("a").value);
    let b = parseFloat(document.getElementById("b").value);
    let c = parseFloat(document.getElementById("c").value);

    if(isNaN(a) || isNaN(b) || isNaN(c)) return;

    let discriminante = b*b - 4*a*c;
    let resultado = document.getElementById("resultado");

    if(discriminante < 0){
        resultado.innerText = "No tiene soluciones reales";
    } else {
        let x1 = (-b + Math.sqrt(discriminante))/(2*a);
        let x2 = (-b - Math.sqrt(discriminante))/(2*a);

        resultado.innerText =
        `x1 = ${x1.toFixed(2)} | x2 = ${x2.toFixed(2)}`;
    }

    dibujarGrafica(a,b,c);
}

function dibujarGrafica(a,b,c){

    let xs=[];
    let ys=[];

    for(let x=-10;x<=10;x+=0.2){
        xs.push(x);
        ys.push(a*x*x + b*x + c);
    }

    let ctx=document.getElementById("grafica");

    if(chart){
        chart.destroy();
    }

    chart=new Chart(ctx,{
        type:'line',
        data:{
            labels:xs,
            datasets:[{
                label:'f(x)=ax²+bx+c',
                data:ys,
                borderWidth:2,
                fill:false
            }]
        },
        options:{
            responsive:false
        }
    });
}