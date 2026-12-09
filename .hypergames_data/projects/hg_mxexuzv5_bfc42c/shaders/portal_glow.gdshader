shader_type canvas_item;

uniform vec4 portal_color : source_color = vec4(1.0, 0.7, 0.2, 1.0);
uniform float speed : hint_range(0.1, 5.0) = 2.0;

void fragment() {
	vec2 uv = UV - vec2(0.5);
	float dist = length(uv);
	float angle = atan(uv.y, uv.x);
	float swirl = sin(angle * 6.0 + TIME * speed - dist * 12.0) * 0.5 + 0.5;
	vec4 tex = texture(TEXTURE, UV);
	vec3 col = mix(tex.rgb, portal_color.rgb * (1.3 + swirl * 0.6), (1.0 - clamp(dist * 2.0, 0.0, 1.0)) * tex.a);
	COLOR = vec4(col, tex.a);
}
